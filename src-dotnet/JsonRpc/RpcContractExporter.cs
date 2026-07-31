using System.Reflection;
using System.Text.Json;

namespace SmartVault.Sidecar.JsonRpc;

/// <summary>导出 sidecar JSON-RPC 契约，供前端构建期生成 TS 类型。</summary>
public static class RpcContractExporter
{
    /// <summary>将路由表导出为构建脚本消费的 JSON 契约。</summary>
    public static string ExportJson(IEnumerable<RpcRoute> routes)
    {
        var emitter = new TypeScriptEmitter();
        var methods = routes
            .OrderBy(r => r.Method, StringComparer.Ordinal)
            .Select(r => new RpcContractMethod
            {
                Method = r.Method,
                Params = r.ParamsType is null ? null : emitter.ToTypeScript(r.ParamsType),
                Result = r.ResultType is null ? "void" : emitter.ToTypeScript(r.ResultType),
                Streaming = r.Streaming
            })
            .ToList();

        var document = new RpcContractDocument
        {
            Methods = methods,
            Types = emitter.Declarations
                .OrderBy(d => d.Name, StringComparer.Ordinal)
                .ToList()
        };

        return JsonSerializer.Serialize(document, JsonRpcOptions.Default);
    }

    private sealed class TypeScriptEmitter
    {
        private readonly Dictionary<string, RpcContractType> _declarations = new(StringComparer.Ordinal);
        private readonly NullabilityInfoContext _nullability = new();

        public IReadOnlyCollection<RpcContractType> Declarations => _declarations.Values;

        public string ToTypeScript(Type type)
        {
            var nullable = Nullable.GetUnderlyingType(type);
            if (nullable != null)
            {
                return $"{ToTypeScript(nullable)} | null";
            }

            if (type == typeof(string) || type == typeof(Guid) || type == typeof(DateTime))
            {
                return "string";
            }
            if (type == typeof(bool))
            {
                return "boolean";
            }
            if (IsNumber(type))
            {
                return "number";
            }
            if (type == typeof(object))
            {
                return "Record<string, unknown>";
            }
            if (type.IsEnum)
            {
                EnsureEnum(type);
                return type.Name;
            }
            if (TryGetDictionaryValue(type, out var valueType))
            {
                return $"Record<string, {ToTypeScript(valueType)}>";
            }
            if (TryGetEnumerableElement(type, out var elementType))
            {
                return $"{ToTypeScript(elementType)}[]";
            }

            EnsureInterface(type);
            return type.Name;
        }

        private void EnsureEnum(Type type)
        {
            if (_declarations.ContainsKey(type.Name))
            {
                return;
            }

            var values = Enum.GetNames(type)
                .Select(JsonNamingPolicy.CamelCase.ConvertName)
                .Select(v => $"'{v}'");
            _declarations[type.Name] = new RpcContractType
            {
                Name = type.Name,
                Declaration = $"export type {type.Name} = {string.Join(" | ", values)}"
            };
        }

        private void EnsureInterface(Type type)
        {
            if (_declarations.ContainsKey(type.Name) || type.Namespace?.StartsWith("SmartVault.Sidecar.Models", StringComparison.Ordinal) != true)
            {
                return;
            }

            _declarations[type.Name] = new RpcContractType
            {
                Name = type.Name,
                Declaration = $"export interface {type.Name} {{\n}}"
            };

            var lines = type
                .GetProperties(BindingFlags.Instance | BindingFlags.Public)
                .Where(p => p.GetMethod != null)
                .Select(PropertyLine)
                .ToList();

            _declarations[type.Name] = new RpcContractType
            {
                Name = type.Name,
                Declaration = $"export interface {type.Name} {{\n{string.Join("\n", lines)}\n}}"
            };
        }

        private string PropertyLine(PropertyInfo property)
        {
            var nullable = IsNullable(property);
            var optional = nullable ? "?" : string.Empty;
            var type = ToTypeScript(Nullable.GetUnderlyingType(property.PropertyType) ?? property.PropertyType);
            if (nullable)
            {
                type = $"{type} | null";
            }
            return $"  {JsonNamingPolicy.CamelCase.ConvertName(property.Name)}{optional}: {type}";
        }

        private bool IsNullable(PropertyInfo property)
        {
            if (Nullable.GetUnderlyingType(property.PropertyType) != null)
            {
                return true;
            }
            if (property.PropertyType.IsValueType)
            {
                return false;
            }
            return _nullability.Create(property).WriteState == NullabilityState.Nullable;
        }

        private static bool IsNumber(Type type) =>
            type == typeof(byte)
            || type == typeof(short)
            || type == typeof(int)
            || type == typeof(long)
            || type == typeof(float)
            || type == typeof(double)
            || type == typeof(decimal);

        private static bool TryGetEnumerableElement(Type type, out Type elementType)
        {
            if (type.IsArray)
            {
                elementType = type.GetElementType()!;
                return true;
            }

            var enumerable = type.IsGenericType && type.GetGenericTypeDefinition() == typeof(IEnumerable<>)
                ? type
                : type.GetInterfaces().FirstOrDefault(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IEnumerable<>));
            if (enumerable != null && type != typeof(string))
            {
                elementType = enumerable.GetGenericArguments()[0];
                return true;
            }

            elementType = typeof(object);
            return false;
        }

        private static bool TryGetDictionaryValue(Type type, out Type valueType)
        {
            var dictionary = type.IsGenericType && type.GetGenericTypeDefinition() == typeof(Dictionary<,>)
                ? type
                : type.GetInterfaces().FirstOrDefault(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IDictionary<,>));
            if (dictionary != null && dictionary.GetGenericArguments()[0] == typeof(string))
            {
                valueType = dictionary.GetGenericArguments()[1];
                return true;
            }

            valueType = typeof(object);
            return false;
        }
    }

    private sealed class RpcContractDocument
    {
        public List<RpcContractMethod> Methods { get; set; } = new();
        public List<RpcContractType> Types { get; set; } = new();
    }

    private sealed class RpcContractMethod
    {
        public string Method { get; set; } = string.Empty;
        public string? Params { get; set; }
        public string Result { get; set; } = "void";
        public bool Streaming { get; set; }
    }

    private sealed class RpcContractType
    {
        public string Name { get; set; } = string.Empty;
        public string Declaration { get; set; } = string.Empty;
    }
}
