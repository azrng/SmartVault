namespace SmartVault.Sidecar.Models;

/// <summary>应用偏好（随备份导出 / 导入还原）。字段可空以兼容旧备份与部分导出。</summary>
public sealed class AppSettingsDto
{
    /// <summary>是否启用 Windows 通知。</summary>
    public bool? NotificationsEnabled { get; set; }

    /// <summary>快速记录成功后是否继续下一条。</summary>
    public bool? ContinueCapture { get; set; }

    /// <summary>主题：light / dark。</summary>
    public string? Theme { get; set; }

    /// <summary>全局快速记录快捷键（Electron Accelerator）。</summary>
    public string? GlobalShortcut { get; set; }
}
