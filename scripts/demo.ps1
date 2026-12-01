# Demo en vivo por HTTP (Windows PowerShell 5.1 o PowerShell 7). No necesita internet.
# Cada ejecucion crea un equipo con codigo DEMO-<hora> para que la demo se pueda repetir.
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 [-Base http://localhost:8000] [-Pausa]
param([string]$Base = "http://localhost:8000", [switch]$Pausa)
$ErrorActionPreference = "Stop"
$sw = [Diagnostics.Stopwatch]::StartNew()

function Paso($titulo) {
    if ($Pausa) { Read-Host "`n[Enter] $titulo" | Out-Null } else { Write-Host "`n=== $titulo" -ForegroundColor Cyan }
}
function Llamar($metodo, $ruta, $cuerpo = $null) {
    Write-Host "> $metodo $ruta" -ForegroundColor Yellow
    $p = @{ Method = $metodo; Uri = "$Base$ruta"; ContentType = "application/json; charset=utf-8" }
    if ($script:Token) { $p.Headers = @{ Authorization = "Bearer $script:Token" } }
    if ($cuerpo) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($cuerpo | ConvertTo-Json)) }
    try {
        $r = Invoke-WebRequest @p -UseBasicParsing
        $codigo = [int]$r.StatusCode; $txt = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
    } catch {
        if (-not $_.Exception.Response) { throw }
        $codigo = [int]$_.Exception.Response.StatusCode
        $txt = $_.ErrorDetails.Message
        if (-not $txt) {
            try { $txt = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream(), [Text.Encoding]::UTF8)).ReadToEnd() } catch { $txt = "" }
        }
    }
    $obj = if ($txt) { $txt | ConvertFrom-Json } else { $null }
    Write-Host "< HTTP $codigo" -ForegroundColor Green
    return @{ codigo = $codigo; datos = $obj }
}

$sufijo = Get-Date -Format "HHmmss"
# Niveles de seguridad: los cambios exigen sesion. La demo entra como admin (usuarios en sql/08_usuarios.sh).
$script:Token = (Invoke-RestMethod -Method POST -Uri "$Base/sesion" -ContentType "application/json" -Body '{"nombre_usuario":"admin","clave":"Admin2026!"}').token

Paso "1. Salud: la app consulta PostgreSQL por la red interna (host db)"
(Llamar GET "/health").datos | Format-List status, database, version, tablas, vistas, equipos

Paso "2. Catalogo (vista vw_catalogo_equipos + fn_equipo_disponible)"
(Llamar GET "/equipos").datos | Select-Object id_equipo, codigo_inventario, categoria, estado, disponible | Format-Table -AutoSize

Paso "3. CRUD: crear un equipo nuevo (POST /equipos)"
$eq = (Llamar POST "/equipos" @{ codigo_inventario = "DEMO-$sufijo"; id_categoria = 3; marca = "Nikon"; modelo = "Z30"; numero_serie = "SN-DEMO-$sufijo" }).datos
$eq | Format-List id_equipo, codigo_inventario, categoria, dias_max_prestamo, disponible
$id = $eq.id_equipo

Paso "4. Prestar el equipo $id a la estudiante 1 (CALL sp_prestar_equipo)"
$pr = (Llamar POST "/prestamos" @{ id_estudiante = 1; id_equipo = $id; dias = 2 }).datos
$pr | Format-List id_prestamo, id_estudiante, id_equipo, fecha_prestamo, fecha_limite
$idPrestamo = $pr.id_prestamo

Paso "5. Intentar prestarlo otra vez: debe responder 409"
$dup = Llamar POST "/prestamos" @{ id_estudiante = 2; id_equipo = $id }
$dup.datos.detail | Format-List

Paso "6. Reporte de prestamos activos (vista vw_prestamos_activos + fn_dias_atraso)"
(Llamar GET "/prestamos/activos").datos | Select-Object id_prestamo, estudiante, codigo_inventario, dias_atraso, vencido | Format-Table -AutoSize

Paso "7. Devolver (CALL sp_devolver_equipo)"
(Llamar POST "/prestamos/$idPrestamo/devolucion" @{ observacion = "Demo en clase" }).datos | Format-List id_prestamo, fecha_devolucion, dias_atraso

Paso "8. Eventos del prestamo: los escribieron los triggers"
(Llamar GET "/prestamos/$idPrestamo/eventos").datos | Select-Object id_evento, tipo, fecha_evento, detalle | Format-Table -AutoSize -Wrap

Paso "9. Borrar un equipo con historial: la FK lo protege (409)"
(Llamar DELETE "/equipos/$id").datos.detail | Format-List

$sw.Stop()
Write-Host ("`nDemo terminada en {0:N1} s (tiempo de maquina, sin explicacion oral)." -f $sw.Elapsed.TotalSeconds) -ForegroundColor Cyan
