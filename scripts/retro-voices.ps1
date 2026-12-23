# Windows PowerShell 5.1. Uses installed voices only, with plain text.
# PowerShell 7 does not include this WinRT bridge. Run with powershell.exe.
[CmdletBinding()]
param(
    [string] $Plan,
    [string] $OutputDirectory = '.',
    [string] $VoiceA,
    [string] $VoiceB,
    [ValidatePattern('^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$')]
    [string] $Language = 'es',
    [ValidateRange(0.75, 1.6)]
    [double] $Rate = 1.0,
    [switch] $List
)
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSEdition -ne 'Desktop') {
    throw 'Usa powershell.exe (Windows PowerShell 5.1).'
}
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$synthType = [Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$audioType = [Windows.Media.SpeechSynthesis.SpeechSynthesisStream,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$installed = @($synthType::AllVoices)
if ($List) {
    $installed | Select-Object DisplayName,Language
    return
}
if (-not $Plan) { throw 'Falta -Plan con la ruta del plano JSON.' }
$source = Get-Item -LiteralPath $Plan
if ($source -isnot [System.IO.FileInfo] -or $source.Length -gt 2097152) {
    throw 'Elige un plano JSON de hasta 2 MB.'
}
$scene = Get-Content -LiteralPath $source.FullName -Encoding UTF8 -Raw | ConvertFrom-Json
$dialogue = $scene.args.dialogue
$lines = $dialogue.lines
if ($scene.command -ne 'compose_set' -or $lines -isnot [array] -or $lines.Count -ne 2) {
    throw 'Abre Guion y voces en una escena de dos personajes, aplica el guion y descarga ese plano.'
}
foreach ($line in $lines) {
    if ($line -isnot [string] -or $line.Length -gt 88 -or $line -match '[<>\x00-\x1f]' -or -not $line.Trim()) {
        throw 'Usa dos frases de texto de hasta 88 caracteres.'
    }
}
$seconds = if ($null -eq $dialogue.seconds) { 6.0 } else { [double] $dialogue.seconds }
if (-not ($seconds -ge 3 -and $seconds -le 18)) { throw 'Duracion incorrecta.' }
$voices = @($installed | Where-Object { $_.Language -eq $Language -or $_.Language.StartsWith($Language + '-') })
if (-not $voices.Count) { throw 'No hay voces locales en ese idioma. Usa -List para ver las voces de Windows.' }
function Select-LocalNarrator([string] $Name, [int] $Index) {
    if (-not $Name) { return $voices[$Index % $voices.Count] }
    $match = @($voices | Where-Object { $_.DisplayName -eq $Name })
    if ($match.Count -ne 1) { throw "Voz no disponible en el idioma seleccionado: $Name" }
    return $match[0]
}
$cast = @((Select-LocalNarrator $VoiceA 0), (Select-LocalNarrator $VoiceB 1))
$directory = [System.IO.Path]::GetFullPath($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory))
[void][System.IO.Directory]::CreateDirectory($directory)
$paths = @('A.wav','B.wav') | ForEach-Object { [System.IO.Path]::Combine($directory,$_) }
foreach ($path in $paths) {
    if (Test-Path -LiteralPath $path) { throw "El archivo ya existe. Elige otra carpeta: $path" }
}
$bridge = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Length -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq ('IAsyncOperation' + [char]96 + '1')
} | Select-Object -First 1
if (-not $bridge) { throw 'No se pudo iniciar el puente de voz local.' }
$waitAudio = $bridge.MakeGenericMethod($audioType)
$minDuration = 3.0
$clips = @{}
foreach ($i in 0,1) {
    $synth = [Activator]::CreateInstance($synthType)
    try {
        $synth.Voice = $cast[$i]
        $synth.Options.SpeakingRate = $Rate
        $pending = $synth.SynthesizeTextToStreamAsync($lines[$i])
        $task = $waitAudio.Invoke($null, @($pending))
        if (-not $task.Wait(20000)) { throw 'La voz local no ha respondido a tiempo.' }
        $audio = $task.Result
        $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($audio)
        $buffer = New-Object System.IO.MemoryStream
        try {
            $stream.CopyTo($buffer)
            $bytes = $buffer.ToArray()
            if ($bytes.Length -lt 44 -or [Text.Encoding]::ASCII.GetString($bytes,0,4) -ne 'RIFF') {
                throw 'No se recibio audio WAV.'
            }
            $length = $bytes.Length / [double][BitConverter]::ToUInt32($bytes,28)
            if ($length -gt 9.01) { throw 'Frase demasiado larga. Acortala o aumenta -Rate.' }
            $minDuration = [Math]::Max($minDuration, [Math]::Ceiling($length * 20) / 10)
            $clips[$i] = $bytes
        } finally {
            $buffer.Dispose()
            $stream.Dispose()
            $audio.Dispose()
        }
    } finally { $synth.Dispose() }
}
foreach ($i in 0,1) {
    $file = [System.IO.File]::Open($paths[$i],[System.IO.FileMode]::CreateNew)
    try { $file.Write($clips[$i],0,$clips[$i].Length) } finally { $file.Dispose() }
    Write-Output ($cast[$i].DisplayName + '  ' + $paths[$i])
}
if ($seconds -lt $minDuration) { Write-Output "Elige al menos $minDuration segundos al aplicar el guion." }
