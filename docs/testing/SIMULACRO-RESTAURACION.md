# Simulacro de restauración en Windows (CON-04)

Comprueba con datos reales que una copia de `respaldar.bat` se puede restaurar entera y que la restauración no pisa cambios posteriores. Se restaura en una carpeta temporal: **el vault no se toca**.

Duración: unos 10 minutos. Hazlo con Obsidian cerrado.

## Pasos

Abre PowerShell en la carpeta del vault.

**1 · Crear una copia nueva**

```powershell
.\respaldar.bat
```

Anota el nombre del archivo `cerebrojm-AAAA-MM-DD_hhmmss.cjmbak`, el número de archivos y el tamaño. Debe terminar con `verificada` y sin «Copia incompleta».

**2 · Restaurar en una carpeta vacía**

```powershell
$sim = Join-Path $env:TEMP "cerebrojm-simulacro"
$copia = "<ruta completa de la copia del paso 1>"
New-Item -ItemType Directory $sim | Out-Null
node _sistema\scripts\restaurar.mjs --vault $sim --archivo $copia
```

Esperado: `N restaurados, 0 sin cambios, 0 omitidos`, con el mismo N que el total del paso 1.

**3 · Comparar con el vault, archivo a archivo**

```powershell
function Huellas($raiz) {
  $h = @{}
  $dirs = @("01 Proyectos", "02 Notas", "03 Diario", "04 Revisiones", "05 Herramientas", "_sistema\adjuntos") |
    ForEach-Object { Join-Path $raiz $_ } | Where-Object { Test-Path -LiteralPath $_ }
  $archivos = @(if ($dirs) { Get-ChildItem -LiteralPath $dirs -Recurse -File -Force })
  $config = Join-Path $raiz "_sistema\config"
  if (Test-Path -LiteralPath $config) { $archivos += Get-ChildItem -LiteralPath $config -Filter *.local.json -File }
  foreach ($f in $archivos) {
    # Lo que la copia no guarda, y respaldo.local.json, que respaldar actualiza después de copiarlo.
    if ($f.Name -like "_Índice*" -or $f.Name -eq ".gitkeep" -or $f.Name -like "*.tmp" -or $f.Name -eq "respaldo.local.json" -or $f.LinkType) { continue }
    $h[$f.FullName.Substring($raiz.Length).TrimStart("\")] = (Get-FileHash -LiteralPath $f.FullName).Hash
  }
  $h
}
$vault = Huellas (Get-Location).Path
$rest = Huellas $sim
"En el vault: $($vault.Count) · restaurados: $($rest.Count)"
"Distintos o que faltan: $(@($vault.Keys | Where-Object { $rest[$_] -ne $vault[$_] }).Count)"
"Sobran en la restauración: $(@($rest.Keys | Where-Object { -not $vault.ContainsKey($_) }).Count)"
```

Esperado: los dos recuentos iguales, `0` distintos y `0` sobrantes. Si algo cambió en el vault entre el paso 1 y este (por ejemplo, la tarea programada de `repos.mjs`), puede salir alguno distinto: repite desde el paso 1.

**4 · Un cambio posterior no se pisa**

```powershell
$nota = Get-ChildItem -LiteralPath (Join-Path $sim "01 Proyectos") -Filter *.md | Select-Object -First 1
Add-Content -LiteralPath $nota.FullName "cambio posterior a la copia"
node _sistema\scripts\restaurar.mjs --vault $sim --archivo $copia
Select-String -LiteralPath $nota.FullName -Pattern "cambio posterior a la copia" -Quiet
```

Esperado: la restauración lista 1 omitido («tu versión local es más reciente») y la última línea devuelve `True`.

**5 · Una contraseña incorrecta no escribe nada**

```powershell
$antes = (Get-ChildItem -LiteralPath $sim -Recurse -File -Force | Measure-Object).Count
node _sistema\scripts\restaurar.mjs --vault $sim --archivo $copia   # escribe una contraseña equivocada
$despues = (Get-ChildItem -LiteralPath $sim -Recurse -File -Force | Measure-Object).Count
"$antes -> $despues"
```

Esperado: un error de contraseña, código de salida 1 y el mismo número de archivos antes y después.

**6 · Limpiar**

```powershell
Remove-Item -LiteralPath $sim -Recurse -Force
```

La carpeta temporal contiene una copia en claro de tus notas: bórrala al terminar.

## Registro

Rellena una fila por simulacro. Sin nombres de notas ni rutas personales.

| Fecha | Windows | Node | Archivos (paso 1) | Tamaño | Paso 2 | Paso 3 | Paso 4 | Paso 5 | Resultado |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |

CON-04 pasa a «Verificada» en `ROADMAP.md` con una fila completa y todos los pasos como se esperaba.
