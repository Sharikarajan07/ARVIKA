; ARVIKA Business Management Software — Phase 0 NSIS Script
; Active database is stored in %LOCALAPPDATA%\ARVIKA\data (NOT in install directory).
; Normal uninstall does NOT delete user data.

!define APP_NAME "ARVIKA"
!define APP_VERSION "0.1.0"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "output\ARVIKA-Phase0-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\ARVIKA"
RequestExecutionLevel user

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "package\*.*"
  CreateDirectory "$LOCALAPPDATA\ARVIKA\data"
  CreateDirectory "$LOCALAPPDATA\ARVIKA\data\backups"
  CreateShortcut "$DESKTOP\ARVIKA.lnk" "$INSTDIR\ARVIKA.cmd"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\ARVIKA.lnk"
  RMDir /r "$INSTDIR\runtime"
  RMDir /r "$INSTDIR\backend"
  RMDir /r "$INSTDIR\frontend"
  Delete "$INSTDIR\ARVIKA.cmd"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  ; Intentionally DO NOT delete $LOCALAPPDATA\ARVIKA\data
SectionEnd
