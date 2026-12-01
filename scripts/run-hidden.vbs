Option Explicit
Dim shell, nodePath, scriptPath, result, files, powershell, lookup
Set shell = CreateObject("WScript.Shell")
nodePath = WScript.Arguments(0)
scriptPath = WScript.Arguments(1)
Set files = CreateObject("Scripting.FileSystemObject")
If Not files.FileExists(nodePath) Then
    ' The Store removes the old version directory when it updates the client.
    powershell = shell.ExpandEnvironmentStrings("%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe")
    Set lookup = shell.Exec(Chr(34) & powershell & Chr(34) & " -NoProfile -NonInteractive -Command " & Chr(34) & _
        "$p = Get-AppxPackage -Name OpenAI.Codex | Where-Object { $_.PackageFamilyName -eq 'OpenAI.Codex_2p2nqsd0c76g0' -and $_.SignatureKind -eq 'Store' -and $_.Status -eq 'Ok' } | Sort-Object Version -Descending | Select-Object -First 1; " & _
        "if ($p) { Join-Path $p.InstallLocation 'app\resources\cua_node\bin\node.exe' }" & Chr(34))
    nodePath = Trim(Replace(Replace(lookup.StdOut.ReadAll, vbCr, ""), vbLf, ""))
    If nodePath = "" Then WScript.Quit 1
    If Not files.FileExists(nodePath) Then WScript.Quit 1
End If
result = shell.Run(Chr(34) & nodePath & Chr(34) & " " & Chr(34) & scriptPath & Chr(34), 0, True)
WScript.Quit result
