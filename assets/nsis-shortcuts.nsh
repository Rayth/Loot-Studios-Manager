; SPDX-License-Identifier: GPL-3.0-only
; Build-only replacement for WinShell calls in the reviewed electron-builder templates.
; Use only Windows COM and the standard NSIS System/Integration headers.
!ifndef STL_NSIS_SHORTCUTS_INCLUDED
!define STL_NSIS_SHORTCUTS_INCLUDED
!include "LogicLib.nsh"
!include "Win\COM.nsh"
!include "Win\Propkey.nsh"
!include "Integration.nsh"

!macro STL_SetShortcutAppId link appid
  ; Preserve all registers. Load the existing shortcut, preserving its target,
  ; arguments, icon and other properties. The pinned Unicode stub is x86.
  Push $0
  Push $1
  Push $2
  Push $3
  Push $4
  Push $5
  Push $6
  Push $7
  Push $8
  Push $9
  Push $R9
  StrCpy $6 "CoInitialize"
  StrCpy $0 0
  StrCpy $1 0
  StrCpy $3 0
  StrCpy $4 0
  StrCpy $5 0
  StrCpy $7 0
  StrCpy $8 "not called"
  System::Call 'ole32::CoInitialize(p0)i.r9'
  StrCpy $8 $9
  ; Compare exact return strings: System's nonnumeric error must not be
  ; coerced to numeric zero by an NSIS integer comparison.
  ${If} $9 == "0"
  ${OrIf} $9 == "1"
  ${OrIf} $9 == "-2147417850" ; RPC_E_CHANGED_MODE: COM already initialized
    StrCpy $6 "CoCreateInstance"
    !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r0 .r8
    ${If} $8 == "0"
    ${AndIf} $0 P<> 0
      StrCpy $6 "QueryInterface(IPersistFile)"
      ${IUnknown::QueryInterface} $0 '("${IID_IPersistFile}",.r1).r8'
      ${If} $8 == "0"
      ${AndIf} $1 P<> 0
        StrCpy $6 "IPersistFile.Load"
        ${IPersistFile::Load} $1 '("${link}",${STGM_READWRITE}).r8'
        ${If} $8 == "0"
          StrCpy $6 "QueryInterface(IPropertyStore)"
          ${IUnknown::QueryInterface} $0 '("${IID_IPropertyStore}",.r3).r8'
          ${If} $8 == "0"
          ${AndIf} $3 P<> 0
            StrCpy $6 "Allocate PROPERTYKEY"
            System::Call '*${SYSSTRUCT_PROPERTYKEY}(${PKEY_AppUserModel_ID})p.r4'
            ${If} $4 P<> 0
              ; Use NSIS's architecture-aware PROPVARIANT helper and a
              ; separately owned UTF-16 buffer. SetValue copies the value;
              ; neither buffer is transferred to the property store.
              StrCpy $6 "Allocate UTF-16 buffer"
              System::Call '*(&w${NSIS_MAX_STRLEN}s)p.r7' "${appid}"
              ${If} $7 P<> 0
                StrCpy $6 "Allocate PROPVARIANT"
                System::Call '*${SYSSTRUCT_PROPVARIANT}(0,0,0)p.r5'
                ${If} $5 P<> 0
                  ${V_SetPointer} $5 ${VT_LPWSTR} $7
                  StrCpy $6 "IPropertyStore.SetValue"
                  ${IPropertyStore::SetValue} $3 '($4,$5).r8'
                  ${If} $8 == "0"
                    StrCpy $6 "IPropertyStore.Commit"
                    ${IPropertyStore::Commit} $3 '().r8'
                    ${If} $8 == "0"
                      StrCpy $6 "IPersistFile.Save"
                      ; Save to the already loaded file (NULL filename).
                      ${IPersistFile::Save} $1 '(p0,1).r8'
                      ${If} $8 == "0"
                        StrCpy $6 "success"
                      ${EndIf}
                    ${EndIf}
                  ${EndIf}
                  System::Free $5
                ${EndIf}
                System::Free $7
              ${EndIf}
              System::Free $4
            ${EndIf}
            ${IUnknown::Release} $3 ""
          ${EndIf}
        ${EndIf}
        ${IUnknown::Release} $1 ""
      ${EndIf}
      ${IUnknown::Release} $0 ""
    ${EndIf}
  ${EndIf}
  ${If} $9 == "0"
  ${OrIf} $9 == "1"
    System::Call 'ole32::CoUninitialize()'
  ${EndIf}
  ${If} $6 != "success"
    DetailPrint "Could not set shortcut application identity: $6 (result $8)."
  ${EndIf}
  !ifdef STL_SHORTCUT_PROBE
    FileOpen $R9 "$EXEDIR\shortcut-trace.txt" a
    FileWrite $R9 "$6|$8$\r$\n"
    FileClose $R9
  !endif
  Pop $R9
  Pop $9
  Pop $8
  Pop $7
  Pop $6
  Pop $5
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Pop $0
!macroend

!macro STL_UnpinShortcut link
  ; Windows may refuse to unpin; retain the standard best-effort behavior.
  ${UnpinShortcut} "${link}"
!macroend

!macro STL_ClearAppDestinations appid
  Push $0
  Push $1
  Push $2
  System::Call 'ole32::CoInitialize(p0)i.r2'
  ${If} $2 >= 0
  ${OrIf} $2 = -2147417850
    !insertmacro ComHlpr_CreateInProcInstance ${CLSID_DestinationList} ${IID_ICustomDestinationList} r1 ""
    ${If} $1 P<> 0
      ${ICustomDestinationList::DeleteList} $1 '("${appid}")'
      ${IUnknown::Release} $1 ""
    ${EndIf}
    !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ApplicationDestinations} ${IID_IApplicationDestinations} r1 ""
    ${If} $1 P<> 0
      ${IApplicationDestinations::SetAppID} $1 '("${appid}").r0'
      ${If} $0 >= 0
        ${IApplicationDestinations::RemoveAllDestinations} $1 ""
      ${EndIf}
      ${IUnknown::Release} $1 ""
    ${EndIf}
  ${EndIf}
  ${If} $2 >= 0
    System::Call 'ole32::CoUninitialize()'
  ${EndIf}
  Pop $2
  Pop $1
  Pop $0
!macroend
!endif
