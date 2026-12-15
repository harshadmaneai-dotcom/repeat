; Kivo installer customisations.
;
; electron-builder's default upgrade step runs the old uninstaller from a temp
; copy with "--updated" and "_?=<install dir>". Uninstallers built with this
; NSIS template return exit code 2 in that mode, so every in-app update fails
; with "Failed to uninstall old application files".
;
; customInit runs before the install section. It removes the old version with
; a plain silent in-place uninstall (which works), clears leftover files and
; registry keys, then electron-builder's own step finds nothing left to do.

!ifndef BUILD_UNINSTALLER

!include "LogicLib.nsh"

Var kivoOldUninstallString
Var kivoOldUninstaller
Var kivoOldDir
Var kivoOldArg
Var kivoWait

!macro customInit
  Call RemoveOldKivo
!macroend

!macro KIVO_REMOVE_OLD ROOT FLAG
  ReadRegStr $kivoOldUninstallString ${ROOT} "Software\Microsoft\Windows\CurrentVersion\Uninstall\${UNINSTALL_APP_KEY}" UninstallString
  ${If} $kivoOldUninstallString != ""
    StrCpy $kivoOldArg "${FLAG}"
    Call KivoParseUninstallerPath
    ${If} $kivoOldUninstaller != ""
      ; Wait up to 20 seconds for Kivo to close before removing its files.
      StrCpy $kivoWait 0
      kivo_wait_${ROOT}:
        nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "if (Get-Process -Name ${PRODUCT_FILENAME} -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"`
        Pop $R0
        ${If} $R0 != 0
          Goto kivo_ready_${ROOT}
        ${EndIf}
        ${If} $kivoWait >= 40
          Goto kivo_ready_${ROOT}
        ${EndIf}
        IntOp $kivoWait $kivoWait + 1
        Sleep 500
        Goto kivo_wait_${ROOT}
      kivo_ready_${ROOT}:
      ${If} ${FileExists} "$kivoOldUninstaller"
        ; No --updated and no _?= : the old uninstaller deletes normally.
        ExecWait '"$kivoOldUninstaller" /S /KEEP_APP_DATA $kivoOldArg' $R0
        Sleep 500
      ${EndIf}
      Call KivoGetParentDir
      ${If} $kivoOldDir != ""
        ${If} ${FileExists} "$kivoOldDir\*.*"
          RMDir /r "$kivoOldDir"
        ${EndIf}
      ${EndIf}
    ${EndIf}
    ; Remove the old entries even if the uninstaller failed, so the default
    ; uninstallOldVersion step cannot fail the install again.
    DeleteRegKey ${ROOT} "Software\Microsoft\Windows\CurrentVersion\Uninstall\${UNINSTALL_APP_KEY}"
    DeleteRegKey ${ROOT} "Software\${APP_GUID}"
  ${EndIf}
!macroend

Function RemoveOldKivo
  Push $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4

  !insertmacro KIVO_REMOVE_OLD HKCU /currentuser

  ; A per-machine install needs administrator rights to remove.
  System::Call 'shell32::IsUserAnAdmin() i .R0'
  ${If} $R0 != 0
    !insertmacro KIVO_REMOVE_OLD HKLM /allusers
  ${EndIf}

  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
FunctionEnd

; Reads the quoted executable path from $kivoOldUninstallString
; (for example: "C:\...\Uninstall Kivo.exe" /currentuser) into $kivoOldUninstaller.
Function KivoParseUninstallerPath
  Push $R1
  Push $R2
  Push $R3
  Push $R4

  StrCpy $kivoOldUninstaller ""
  StrCpy $R1 0
  kivo_trim_loop:
    StrCpy $R3 $kivoOldUninstallString 1 $R1
    ${If} $R3 == " "
      IntOp $R1 $R1 + 1
      Goto kivo_trim_loop
    ${EndIf}

  ${If} $R3 == '"'
    IntOp $R1 $R1 + 1
    StrCpy $R4 $R1
    kivo_quote_loop:
      StrCpy $R3 $kivoOldUninstallString 1 $R1
      ${If} $R3 == ""
        Goto kivo_quote_end
      ${EndIf}
      ${If} $R3 == '"'
        Goto kivo_quote_end
      ${EndIf}
      IntOp $R1 $R1 + 1
      Goto kivo_quote_loop
    kivo_quote_end:
    IntOp $R2 $R1 - $R4
    StrCpy $kivoOldUninstaller $kivoOldUninstallString $R2 $R4
  ${Else}
    ; Unquoted path: read up to the first space.
    StrCpy $R4 $R1
    kivo_plain_loop:
      StrCpy $R3 $kivoOldUninstallString 1 $R1
      ${If} $R3 == ""
      ${OrIf} $R3 == " "
        Goto kivo_plain_end
      ${EndIf}
      IntOp $R1 $R1 + 1
      Goto kivo_plain_loop
    kivo_plain_end:
    IntOp $R2 $R1 - $R4
    StrCpy $kivoOldUninstaller $kivoOldUninstallString $R2 $R4
  ${EndIf}

  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
FunctionEnd

; Copies the folder part of $kivoOldUninstaller into $kivoOldDir.
Function KivoGetParentDir
  Push $R1
  Push $R2

  StrCpy $kivoOldDir $kivoOldUninstaller
  StrLen $R1 $kivoOldDir
  kivo_parent_loop:
    ${If} $R1 <= 0
      StrCpy $kivoOldDir ""
      Goto kivo_parent_done
    ${EndIf}
    IntOp $R1 $R1 - 1
    StrCpy $R2 $kivoOldDir 1 $R1
    ${If} $R2 == "\"
      StrCpy $kivoOldDir $kivoOldDir $R1
      Goto kivo_parent_done
    ${EndIf}
    Goto kivo_parent_loop
  kivo_parent_done:

  Pop $R2
  Pop $R1
FunctionEnd

!endif
