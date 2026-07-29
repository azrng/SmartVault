using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Xml.Linq;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Integrations;

/// <summary>
/// 坚果云等 WebDAV 服务封装。复用单一静态 HttpClient；凭据按请求注入，绝不持久化。
/// 仅承载协议能力；诊断日志走 stderr，且不打印账号 / 应用密码。
/// </summary>
public sealed class WebDavClient
{
    /// <summary>云端固定备份目录名（位于 WebDAV 根下）。</summary>
    private const string RemoteDir = "SmartVault";

    /// <summary>PROPFIND 请求体：索取大小、修改时间、资源类型。</summary>
    private const string PropfindBody =
        """<?xml version="1.0" encoding="utf-8"?><D:propfind xmlns:D="DAV:"><D:prop><D:getcontentlength/><D:getlastmodified/><D:resourcetype/></D:prop></D:propfind>""";

    // 复用单一 HttpClient 避免 socket 耗尽；凭据在每条请求上设置，不放默认头
    private static readonly HttpClient Http = new()
    {
        // 略小于 sidecar 单请求 15s 超时，使 WebDAV 侧先返回友好错误而非协议层超时
        Timeout = TimeSpan.FromSeconds(12)
    };

    /// <summary>测试连接：对根目录发 Depth:0 的 PROPFIND，验证凭据与可达性。</summary>
    public async Task<SyncTestResultDto> TestConnectionAsync(string url, string user, string token, CancellationToken ct)
    {
        try
        {
            var baseUri = NormalizeBase(url);
            using var req = PropfindRequest(baseUri, user, token, depth: "0");
            using var resp = await Http.SendAsync(req, ct).ConfigureAwait(false);
            if (resp.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
            {
                return new SyncTestResultDto { Ok = false, Message = "认证失败，请检查账号与应用密码" };
            }

            if (!resp.IsSuccessStatusCode && resp.StatusCode != HttpStatusCode.MultiStatus)
            {
                return new SyncTestResultDto { Ok = false, Message = $"服务器返回 {(int)resp.StatusCode}" };
            }

            return new SyncTestResultDto { Ok = true, Message = "连接成功" };
        }
        catch (OperationCanceledException)
        {
            return new SyncTestResultDto { Ok = false, Message = "连接超时" };
        }
        catch (HttpRequestException ex)
        {
            return new SyncTestResultDto { Ok = false, Message = $"网络错误：{ex.Message}" };
        }
    }

    /// <summary>列出云端备份目录下全部 .zip 备份（不含事项数），按时间倒序。</summary>
    public async Task<List<BackupEntryDto>> ListBackupsAsync(string url, string user, string token, CancellationToken ct)
    {
        var dirUri = new Uri(NormalizeBase(url), RemoteDir + "/");
        using var req = PropfindRequest(dirUri, user, token, depth: "1");
        using var resp = await Http.SendAsync(req, ct).ConfigureAwait(false);
        if (resp.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
        {
            throw new DomainException("sync_auth", "认证失败，请检查账号与应用密码");
        }

        // 目录不存在视为空列表（用户尚未上传过），不报错
        if (resp.StatusCode == HttpStatusCode.NotFound)
        {
            return new List<BackupEntryDto>();
        }

        if (!resp.IsSuccessStatusCode && resp.StatusCode != HttpStatusCode.MultiStatus)
        {
            throw new DomainException("sync_remote", $"读取云端列表失败：{(int)resp.StatusCode}");
        }

        var body = await resp.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
        return ParseEntries(body);
    }

    /// <summary>确保云端备份目录存在（已存在则跳过）。</summary>
    public async Task EnsureDirAsync(string url, string user, string token, CancellationToken ct)
    {
        var dirUri = new Uri(NormalizeBase(url), RemoteDir + "/");
        using var req = new HttpRequestMessage(new HttpMethod("MKCOL"), dirUri);
        SetAuth(req, user, token);
        using var resp = await Http.SendAsync(req, ct).ConfigureAwait(false);
        // 201 新建 / 405 已存在（方法不允许）/ 200 某些服务器已存在都视为成功
        if (resp.StatusCode is HttpStatusCode.Created
            or HttpStatusCode.MethodNotAllowed
            or HttpStatusCode.OK)
        {
            return;
        }

        throw new DomainException("sync_remote", $"创建云端目录失败：{(int)resp.StatusCode}");
    }

    /// <summary>上传字节内容到云端指定文件名（覆盖同名）。</summary>
    public async Task PutAsync(string url, string user, string token, string name, byte[] content, CancellationToken ct)
    {
        var fileUri = new Uri(NormalizeBase(url), $"{RemoteDir}/{name}");
        using var req = new HttpRequestMessage(HttpMethod.Put, fileUri);
        SetAuth(req, user, token);
        req.Content = new ByteArrayContent(content);
        req.Content.Headers.ContentType = new MediaTypeHeaderValue("application/zip");
        using var resp = await Http.SendAsync(req, ct).ConfigureAwait(false);
        ThrowIfAuthFailed(resp);
        if (!resp.IsSuccessStatusCode)
        {
            throw new DomainException("sync_remote", $"上传失败：{(int)resp.StatusCode}");
        }
    }

    /// <summary>下载云端指定备份为字节数组。</summary>
    public async Task<byte[]> DownloadAsync(string url, string user, string token, string name, CancellationToken ct)
    {
        var fileUri = new Uri(NormalizeBase(url), $"{RemoteDir}/{name}");
        using var req = new HttpRequestMessage(HttpMethod.Get, fileUri);
        SetAuth(req, user, token);
        using var resp = await Http.SendAsync(req, ct).ConfigureAwait(false);
        ThrowIfAuthFailed(resp);
        if (resp.StatusCode == HttpStatusCode.NotFound)
        {
            throw new DomainException("sync_not_found", "云端备份不存在或已被删除");
        }

        if (!resp.IsSuccessStatusCode)
        {
            throw new DomainException("sync_remote", $"下载失败：{(int)resp.StatusCode}");
        }

        return await resp.Content.ReadAsByteArrayAsync(ct).ConfigureAwait(false);
    }

    /// <summary>删除云端指定备份（不存在视为成功）。</summary>
    public async Task DeleteAsync(string url, string user, string token, string name, CancellationToken ct)
    {
        var fileUri = new Uri(NormalizeBase(url), $"{RemoteDir}/{name}");
        using var req = new HttpRequestMessage(HttpMethod.Delete, fileUri);
        SetAuth(req, user, token);
        using var resp = await Http.SendAsync(req, ct).ConfigureAwait(false);
        ThrowIfAuthFailed(resp);
        if (!resp.IsSuccessStatusCode && resp.StatusCode != HttpStatusCode.NotFound)
        {
            throw new DomainException("sync_remote", $"删除失败：{(int)resp.StatusCode}");
        }
    }

    /// <summary>解析 PROPFIND multistatus 响应，提取 .zip 文件的名称 / 大小 / 修改时间。</summary>
    private static List<BackupEntryDto> ParseEntries(string xml)
    {
        var result = new List<BackupEntryDto>();
        try
        {
            var doc = XDocument.Parse(xml);
            // DAV 命名空间前缀各服务器不一，按 LocalName 匹配以兼容
            foreach (var resp in doc.Descendants().Where(e => e.Name.LocalName == "response"))
            {
                var href = resp.Descendants()
                    .FirstOrDefault(e => e.Name.LocalName == "href")?.Value?.Trim();
                if (string.IsNullOrEmpty(href))
                {
                    continue;
                }

                // 排除目录本身
                var isDir = resp.Descendants().Any(e => e.Name.LocalName == "collection");
                if (isDir)
                {
                    continue;
                }

                var name = Uri.UnescapeDataString(href.Split('/').Last(s => s.Length > 0));
                if (!name.EndsWith(".zip", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                var sizeStr = resp.Descendants()
                    .FirstOrDefault(e => e.Name.LocalName == "getcontentlength")?.Value;
                long.TryParse(sizeStr, out var size);

                var mtimeStr = resp.Descendants()
                    .FirstOrDefault(e => e.Name.LocalName == "getlastmodified")?.Value;

                result.Add(new BackupEntryDto
                {
                    Name = name,
                    ExportedAt = ParseHttpDate(mtimeStr),
                    SizeBytes = size
                });
            }
        }
        catch
        {
            // XML 解析失败不致命：返回已成功解析的部分
        }

        return result.OrderByDescending(e => e.ExportedAt).ToList();
    }

    /// <summary>构造 PROPFIND 请求（携带凭据与 Depth 头）。</summary>
    private static HttpRequestMessage PropfindRequest(Uri uri, string user, string token, string depth)
    {
        var req = new HttpRequestMessage(new HttpMethod("PROPFIND"), uri);
        SetAuth(req, user, token);
        req.Headers.Add("Depth", depth);
        req.Content = new StringContent(PropfindBody, Encoding.UTF8, "application/xml");
        return req;
    }

    /// <summary>设置 Basic 认证头。</summary>
    private static void SetAuth(HttpRequestMessage req, string user, string token)
    {
        var basic = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{user}:{token}"));
        req.Headers.Authorization = new AuthenticationHeaderValue("Basic", basic);
    }

    /// <summary>401/403 统一转为认证失败业务异常。</summary>
    private static void ThrowIfAuthFailed(HttpResponseMessage resp)
    {
        if (resp.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
        {
            throw new DomainException("sync_auth", "认证失败，请检查账号与应用密码");
        }
    }

    /// <summary>规范化 WebDAV 基地址，保证以 / 结尾。</summary>
    private static Uri NormalizeBase(string url)
    {
        var u = (url ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(u))
        {
            throw new DomainException("invalid_params", "未配置 WebDAV 地址");
        }

        if (!u.EndsWith('/'))
        {
            u += "/";
        }

        return new Uri(u);
    }

    /// <summary>HTTP 日期（RFC1123）→ ISO 8601；解析失败原样返回。</summary>
    private static string ParseHttpDate(string? s)
    {
        if (string.IsNullOrEmpty(s))
        {
            return string.Empty;
        }

        return DateTimeOffset.TryParse(
            s,
            System.Globalization.CultureInfo.InvariantCulture,
            System.Globalization.DateTimeStyles.AssumeUniversal,
            out var dto)
            ? dto.UtcDateTime.ToString("o")
            : s;
    }
}
