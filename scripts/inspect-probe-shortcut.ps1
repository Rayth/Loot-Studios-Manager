# Build-only independent readback of the synthetic shortcut; no target launch.
param([Parameter(Mandatory=$true)][string]$Path)
$ErrorActionPreference='Stop'
if ($env:GITHUB_ACTIONS -cne 'true' -or $env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or $env:RUNNER_OS -cne 'Windows') { throw 'Hosted probe only.' }
$full=[IO.Path]::GetFullPath($Path)
$parent=Split-Path -Parent $full
if ((Split-Path -Leaf $full) -cne 'Probe shortcut.lnk' -or (Split-Path -Leaf $parent) -notlike 'stl shortcut probe *' -or (Split-Path -Parent $parent) -ine [IO.Path]::GetFullPath($env:RUNNER_TEMP).TrimEnd('\')) { throw 'Unexpected probe path.' }
$item=Get-Item -LiteralPath $full -Force
if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unsafe probe shortcut.' }
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
public static class StlShortcutProbe {
  [StructLayout(LayoutKind.Sequential)] public struct Key { public Guid fmtid; public uint pid; }
  [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface Store {
    [PreserveSig] int GetCount(out uint count);
    [PreserveSig] int GetAt(uint index, out Key key);
    [PreserveSig] int GetValue(ref Key key, IntPtr value);
    [PreserveSig] int SetValue(ref Key key, IntPtr value);
    [PreserveSig] int Commit();
  }
  [DllImport("ole32.dll")] static extern int PropVariantClear(IntPtr value);
  public static string Read(string path) {
    object obj=Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("00021401-0000-0000-C000-000000000046")));
    int size=IntPtr.Size==8?24:16; IntPtr pv=Marshal.AllocCoTaskMem(size);
    try {
      for(int i=0;i<size;i++) Marshal.WriteByte(pv,i,0);
      ((IPersistFile)obj).Load(path,0);
      Key key=new Key {fmtid=new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"),pid=5};
      Marshal.ThrowExceptionForHR(((Store)obj).GetValue(ref key,pv));
      int vt=Marshal.ReadInt16(pv);
      if(vt==0) return "";
      if(vt!=31 && vt!=8) throw new InvalidOperationException("Unexpected property type: "+vt);
      return Marshal.PtrToStringUni(Marshal.ReadIntPtr(pv,8));
    } finally {PropVariantClear(pv);Marshal.FreeCoTaskMem(pv);Marshal.FinalReleaseComObject(obj);}
  }
}
'@
$shell=New-Object -ComObject Shell.Application
$wscript=New-Object -ComObject WScript.Shell
try {
  $shortcut=$wscript.CreateShortcut($full)
  $folder=$shell.NameSpace($parent)
  if ($null -eq $folder) { throw 'Probe folder not found.' }
  $entry=$folder.ParseName((Split-Path -Leaf $full))
  if ($null -eq $entry) { throw 'Probe shortcut not found.' }
  [ordered]@{direct=[StlShortcutProbe]::Read($full);shell=[string]$entry.ExtendedProperty('System.AppUserModel.ID');targetMatches=($shortcut.TargetPath -ieq (Join-Path ([Environment]::SystemDirectory) 'notepad.exe') -or $shortcut.TargetPath -ieq (Join-Path $env:WINDIR 'SysWOW64\notepad.exe'))} | ConvertTo-Json -Compress
} finally { $null=[Runtime.InteropServices.Marshal]::ReleaseComObject($wscript);$null=[Runtime.InteropServices.Marshal]::ReleaseComObject($shell) }
