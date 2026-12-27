# Workstation setup and hardware verification

Run as a normal user with access to the scanner. Start with a blank sheet or a fictional test document. Avoid sensitive originals.

## NAPS2

Install [NAPS2](https://www.naps2.com/) separately. Check the [command line reference](https://www.naps2.com/doc/command-line) for your installation. The service executes the program directly. Shell aliases do not apply.

| Platform | Default executable | Prefix | Default driver |
| --- | --- | --- | --- |
| Windows | `C:/Program Files/NAPS2/NAPS2.Console.exe` | none | wia |
| macOS | `/Applications/NAPS2.app/Contents/MacOS/NAPS2` | console | apple |
| Linux | `naps2` on PATH | console | sane |

On Windows, try this from PowerShell before enabling hardware mode:

```powershell
& 'C:/Program Files/NAPS2/NAPS2.Console.exe' --listdevices --driver wia
```

For TWAIN, repeat with `twain` and set `SCAN_DRIVER=twain`. On Linux try `naps2 console --listdevices --driver sane`. Use a native package. Flatpak wrappers are not configured.

OpenScanBridge requests the glass source without a saved profile. Avoid identical scanner names. The adapter drops duplicates and ambiguous partial names. Check the returned names against the driver utility. Devices requiring a feeder or an interactive driver prompt may fail.

## Direct SANE

Set `SCAN_MODE=sane`. Confirm that [scanimage](https://www.sane-project.org/man/scanimage.1.html) is on PATH and lists the intended device with `scanimage -L`. Check permissions under the same OS account that starts the service. For PDF, install [img2pdf](https://manpages.debian.org/stable/img2pdf/img2pdf.1.en.html) on PATH as well. The default source comes from the backend. Device names may contain network addresses. Keep them private.

## Acceptance checklist

1. Run the demo first. Confirm a file opens and a bad token fails.
2. Switch to one hardware backend. Check the list before loading a test page.
3. Capture one PNG at 150 DPI and one PDF at 300 DPI using the API. Inspect page count, dimensions, orientation and legibility.
4. Disconnect the device and refresh. Ensure the old ID cannot trigger another device.
5. Stop the service. Check the temporary directory for leftovers after any interrupted job.

When reporting results, share only OS, tool versions, driver family, scanner model and redacted outcomes. Never attach raw diagnostics containing paths, serial numbers or document contents.
