# Synthetic English test data only. No microphone or network.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$folder = Join-Path (Get-Location) 'work\benchmark-voices'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$lines = Get-Content -LiteralPath "$PSScriptRoot\..\docs\bench\prompts.txt" -Encoding UTF8
for($i=0;$i -lt $lines.Length;$i++){
    $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
    try {
        $voices = @($s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'en-*' })
        if(!$voices.Length){throw 'Install a local Windows English voice first.'}
        $s.SelectVoice($voices[$i % $voices.Length].VoiceInfo.Name)
        $s.Rate = @(-1,0,1,2)[$i % 4]
        $s.SetOutputToWaveFile((Join-Path $folder "$i.wav"))
        $s.Speak($lines[$i].Replace('|',' '))
        Write-Output "$i $($s.Voice.Name) $($s.Rate)"
    } finally { $s.Dispose() }
}
