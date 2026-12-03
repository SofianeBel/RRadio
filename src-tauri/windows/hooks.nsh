; TuneWheel shipped as RRadio up to 0.1.7. The NSIS installer keys its folder,
; its Add/Remove Programs entry and its shortcuts on the product name, so an
; RRadio install would otherwise stay next to TuneWheel. Remove it first.
;
; The old uninstaller runs silently: it closes a running rradio.exe and leaves
; the app data alone (its "delete app data" box is never ticked in silent mode).
; The bundle identifier did not change, so TuneWheel reads the same settings.
!macro NSIS_HOOK_PREINSTALL
  Push $0
  Push $1

  ; Same lookup Tauri uses for its own reinstall: install dir under the
  ; manufacturer key, uninstaller next to the exe. Hardcoded on purpose: this
  ; is where the old RRadio builds wrote (manufacturer "sifly", from the
  ; identifier), whatever the manufacturer of this build is.
  ReadRegStr $1 HKCU "Software\sifly\RRadio" ""
  ${If} $1 != ""
  ${AndIf} ${FileExists} "$1\uninstall.exe"
    DetailPrint "Removing the previous RRadio install from $1"
    ClearErrors
    ; _?= runs the uninstaller in place so ExecWait really waits for it.
    ExecWait '"$1\uninstall.exe" /S _?=$1' $0
    ${IfThen} ${Errors} ${|} StrCpy $0 2 ${|}
    ${If} $0 = 0
      ; In place, the uninstaller cannot delete itself or its folder.
      Delete "$1\uninstall.exe"
      ${If} $1 != $INSTDIR
        RMDir "$1"
      ${EndIf}
      DeleteRegKey HKCU "Software\sifly\RRadio"
    ${Else}
      DetailPrint "RRadio uninstaller exited with code $0, leaving it installed"
    ${EndIf}
  ${EndIf}

  Pop $1
  Pop $0
!macroend
