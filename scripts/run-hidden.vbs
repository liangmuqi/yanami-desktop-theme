Option Explicit
Dim shell, files, powershell, resolver, lookup, nodePath, scriptPath, quote
Set shell = CreateObject("WScript.Shell")
Set files = CreateObject("Scripting.FileSystemObject")
quote = Chr(34)
' Older tasks pass an obsolete runtime path before the worker script.
scriptPath = WScript.Arguments(WScript.Arguments.Count - 1)
resolver = files.BuildPath(files.GetParentFolderName(WScript.ScriptFullName), "resolve-client.ps1")
powershell = shell.ExpandEnvironmentStrings("%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe")
Set lookup = shell.Exec(quote & powershell & quote & " -NoProfile -NonInteractive -WindowStyle Hidden -File " & quote & resolver & quote & " -RuntimePath")
nodePath = Trim(Replace(Replace(lookup.StdOut.ReadAll, vbCr, ""), vbLf, ""))
If Not files.FileExists(nodePath) Then WScript.Quit 1
WScript.Quit shell.Run(quote & nodePath & quote & " " & quote & scriptPath & quote, 0, True)
