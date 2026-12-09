; Stage 6B. Use electron-builder's supported hooks; do not replace its signed
; uninstaller generation pipeline. The build-specific payload list is generated
; by afterPack, before NSIS compilation.
!include "stage6b-payload.generated.nsh"

!macro STLGuardFunctions Prefix
Function ${Prefix}STLRefuse
  MessageBox MB_OK|MB_ICONSTOP "Installation or removal refused: unsafe installation location, unexpected files, or unsupported legacy installation. No library or profile cleanup is permitted. See the user guide." /SD IDOK
  SetErrorLevel 2
  Quit
FunctionEnd

; Check directory attributes without following reparse points. Missing paths
; are permitted only for an ordinary fresh installation.
Function ${Prefix}STLCheckAncestors
  StrCpy $STLPath $INSTDIR
  ${Do}
    System::Call 'kernel32::GetFileAttributesW(w "$STLPath") i.r0 ?e'
    Pop $STLError
    ${If} $0 == -1
      ${If} $STLError != 2
      ${AndIf} $STLError != 3
        Call ${Prefix}STLRefuse
      ${EndIf}
    ${Else}
      IntOp $1 $0 & 0x410
      ${If} $1 != 16
        Call ${Prefix}STLRefuse
      ${EndIf}
    ${EndIf}
    ${GetParent} "$STLPath" $1
    ${If} $1 == ""
    ${OrIf} $1 == $STLPath
      ${ExitDo}
    ${EndIf}
    StrCpy $STLPath $1
  ${Loop}
FunctionEnd

Function ${Prefix}STLCheckDirectory
  StrCpy $STLPath "$INSTDIR$STLDirectory"
  System::Call 'kernel32::GetFileAttributesW(w "$STLPath") i.r0 ?e'
  Pop $STLError
  ${If} $0 == -1
    ${If} $STLError == 2
    ${OrIf} $STLError == 3
      Return
    ${EndIf}
    Call ${Prefix}STLRefuse
  ${EndIf}
  IntOp $1 $0 & 0x410
  ${If} $1 != 16
    Call ${Prefix}STLRefuse
  ${EndIf}
  ClearErrors
  FindFirst $STLHandle $STLEntry "$STLPath\*"
  ${If} ${Errors}
    Call ${Prefix}STLRefuse
  ${EndIf}
  ${DoWhile} $STLEntry != ""
    ${If} $STLEntry != "."
    ${AndIf} $STLEntry != ".."
      ; A fresh, unregistered target must be completely empty.
      ${If} $STLRegistered != 1
        Call ${Prefix}STLRefuse
      ${EndIf}
      StrCpy $STLRelative "$STLDirectory\$STLEntry"
      System::Call 'kernel32::GetFileAttributesW(w "$INSTDIR$STLRelative") i.r0'
      ${If} $0 == -1
        Call ${Prefix}STLRefuse
      ${EndIf}
      IntOp $1 $0 & 0x400
      ${If} $1 != 0
        Call ${Prefix}STLRefuse
      ${EndIf}
      IntOp $STLKind $0 & 16
      StrCpy $STLAllowed 0
      !insertmacro STLAllowedPayload
      ${If} $STLAllowed != 1
        Call ${Prefix}STLRefuse
      ${EndIf}
    ${EndIf}
    ClearErrors
    FindNext $STLHandle $STLEntry
    ${If} ${Errors}
      ${ExitDo}
    ${EndIf}
  ${Loop}
  FindClose $STLHandle
FunctionEnd

Function ${Prefix}STLValidate
  ; Fixed standard-user destination. Deliberately refuse custom legacy paths,
  ; all-users installations, alternate registry entries and /D overrides to
  ; another path rather than migrating or deleting an unverified directory.
  SetShellVarContext current
  StrCpy $STLExpected "$LOCALAPPDATA\Programs\${APP_FILENAME}"
  ${If} $INSTDIR != $STLExpected
  ${OrIf} $installMode != "CurrentUser"
  ${OrIf} ${isDeleteAppData}
    Call ${Prefix}STLRefuse
  ${EndIf}
  ; Match the upstream uninstaller's own parser as well as the installer flag.
  ClearErrors
  ${GetParameters} $0
  ${GetOptions} $0 "--delete-app-data" $1
  ${IfNot} ${Errors}
    Call ${Prefix}STLRefuse
  ${EndIf}
  ClearErrors
  ReadRegStr $0 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
  ReadRegStr $1 HKLM "${UNINSTALL_REGISTRY_KEY}" UninstallString
  ${If} $0 != ""
  ${OrIf} $1 != ""
    Call ${Prefix}STLRefuse
  ${EndIf}
  !ifdef UNINSTALL_REGISTRY_KEY_2
    ReadRegStr $0 HKLM "${UNINSTALL_REGISTRY_KEY_2}" UninstallString
    ReadRegStr $1 HKCU "${UNINSTALL_REGISTRY_KEY_2}" UninstallString
    ${If} $0 != ""
    ${OrIf} $1 != ""
      Call ${Prefix}STLRefuse
    ${EndIf}
  !endif
  ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  ReadRegStr $1 HKCU "${UNINSTALL_REGISTRY_KEY}" UninstallString
  StrCpy $STLRegistered 0
  ${If} $0 != ""
  ${OrIf} $1 != ""
    ${If} $0 != $STLExpected
    ${OrIf} $1 != '$\"$STLExpected\${UNINSTALL_FILENAME}$\" /currentuser'
      Call ${Prefix}STLRefuse
    ${EndIf}
    StrCpy $STLRegistered 1
  ${EndIf}
  Call ${Prefix}STLCheckAncestors
  !insertmacro STLCheckPayloadDirectories "${Prefix}"
  ${If} $STLRegistered == 1
    IfFileExists "$INSTDIR\${APP_EXECUTABLE_FILENAME}" +2 0
      Call ${Prefix}STLRefuse
    IfFileExists "$INSTDIR\resources\app.asar" +2 0
      Call ${Prefix}STLRefuse
    IfFileExists "$INSTDIR\${UNINSTALL_FILENAME}" +2 0
      Call ${Prefix}STLRefuse
  ${EndIf}
FunctionEnd
!macroend

!macro customHeader
  Var STLExpected
  Var STLRegistered
  Var STLDirectory
  Var STLPath
  Var STLRelative
  Var STLKind
  Var STLAllowed
  Var STLHandle
  Var STLEntry
  Var STLError
  !ifdef BUILD_UNINSTALLER
    !insertmacro STLGuardFunctions "un."
  !else
    !insertmacro STLGuardFunctions ""
  !endif
!macroend

!macro customInit
  Call STLValidate
!macroend

!macro customInstallMode
  !ifndef BUILD_UNINSTALLER
    ; The assisted UI must not change the destination after validation.
    Call STLValidate
    StrCpy $isForceCurrentInstall "1"
  !endif
!macroend

!macro customUnInit
  Call un.STLValidate
  ${If} $STLRegistered != 1
    Call un.STLRefuse
  ${EndIf}
!macroend

!macro customUnInstall
  Call un.STLValidate
  ${If} $STLRegistered != 1
    Call un.STLRefuse
  ${EndIf}
!macroend

!macro customRemoveFiles
  Call un.STLValidate
  SetOutPath $TEMP
  !insertmacro STLRemovePayload
!macroend

!macro customUnInstallCheck
  ; The upstream default can continue when launching an old uninstaller fails.
  ; Do not write a new payload over an incompletely removed old installation.
  ${If} ${Errors}
  ${OrIf} $R0 != 0
    Call STLRefuse
  ${EndIf}
!macroend
