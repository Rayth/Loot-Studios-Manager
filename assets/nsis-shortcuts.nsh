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
  ; Preserve every register used, including the HRESULTs. Load the existing
  ; shortcut rather than creating a new one (target, args, icon remain intact).
  Push $0
  Push $1
  Push $2
  Push $3
  Push $4
  Push $5
  Push $6
  Push $9
  StrCpy $6 -1
  System::Call 'ole32::CoInitialize(p0)i.r9'
  ${If} $9 >= 0
  ${OrIf} $9 = -2147417850 ; RPC_E_CHANGED_MODE: COM already initialized
    !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r0 ""
    ${If} $0 P<> 0
      ${IUnknown::QueryInterface} $0 '("${IID_IPersistFile}",.r1)'
      ${If} $1 P<> 0
        ${IPersistFile::Load} $1 '("${link}",${STGM_READWRITE}).r2'
        ${If} $2 >= 0
          ${IUnknown::QueryInterface} $0 '("${IID_IPropertyStore}",.r3)'
          ${If} $3 P<> 0
            System::Call '*${SYSSTRUCT_PROPERTYKEY}(${PKEY_AppUserModel_ID})p.r4'
            ; NSIS 3.12 x86 Unicode: PROPVARIANT is 16 bytes. Use the OS
            ; initializer and clearer so the LPWSTR is owned correctly.
            System::Alloc 16
            Pop $5
            ${If} $4 P<> 0
            ${AndIf} $5 P<> 0
              System::Call 'propsys::InitPropVariantFromString(w "${appid}",p r5)i.r2'
              ${If} $2 >= 0
                ${IPropertyStore::SetValue} $3 '($4,$5).r2'
                ${If} $2 >= 0
                  ${IPropertyStore::Commit} $3 '().r2'
                  ${If} $2 >= 0
                    ${IPersistFile::Save} $1 '("${link}",1).r6'
                  ${EndIf}
                ${EndIf}
                System::Call 'ole32::PropVariantClear(p r5)i'
              ${EndIf}
            ${EndIf}
            ${If} $5 P<> 0
              System::Free $5
            ${EndIf}
            ${If} $4 P<> 0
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
  ${If} $9 >= 0
    System::Call 'ole32::CoUninitialize()'
  ${EndIf}
  ${If} $6 < 0
    DetailPrint "Could not set shortcut application identity."
  ${EndIf}
  Pop $9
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
