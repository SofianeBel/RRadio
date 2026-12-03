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
  Push $2
  Push $3
  Push $4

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

  ; RRadio also shipped as an MSI, installed for all users under Program Files.
  ; Windows Installer files it under a product code that changes with every
  ; version, so find it the way Tauri finds its own MSI installs: an Add/Remove
  ; Programs entry named RRadio, published by sifly, owned by Windows Installer.
  ; .onInit already switched to the 64-bit registry view, where the x64 MSI writes.
  StrCpy $2 0
  ${Do}
    EnumRegKey $1 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall" $2
    ${IfThen} $1 == "" ${|} ${ExitDo} ${|}
    IntOp $2 $2 + 1
    ReadRegStr $0 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$1" "DisplayName"
    ReadRegStr $3 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$1" "Publisher"
    ReadRegDWORD $4 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$1" "WindowsInstaller"
    ${If} "$0|$3|$4" == "RRadio|sifly|1"
      DetailPrint "Removing the previous RRadio MSI install $1"
      ; The MSI app runs as rradio.exe too: close it first so no file is in use.
      !insertmacro CheckIfAppIsRunning "${MAINBINARYNAME}.exe" "RRadio"
      ; Removing an all-users install needs admin rights. With a UI, Windows asks
      ; for them (UAC); a silent run that is not elevated fails and moves on.
      ${If} ${Silent}
        StrCpy $3 "/qn"
      ${Else}
        StrCpy $3 "/passive"
      ${EndIf}
      ClearErrors
      ExecWait '"$SYSDIR\msiexec.exe" /x $1 $3 /norestart' $0
      ${IfThen} ${Errors} ${|} StrCpy $0 -1 ${|}
      ${If} $0 = 0
      ${OrIf} $0 = 3010
        DetailPrint "RRadio MSI removed"
      ${Else}
        DetailPrint "RRadio MSI uninstall exited with code $0, leaving it installed"
      ${EndIf}
      ${ExitDo}
    ${EndIf}
  ${Loop}

  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Pop $0
!macroend
