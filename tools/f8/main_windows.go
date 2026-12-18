package main

import (
	"strings"

	"runtime"
	"syscall"
	"time"
	"unsafe"
)

var user = syscall.NewLazyDLL("user32.dll")
var shell = syscall.NewLazyDLL("shell32.dll")

func wide(s string) *uint16 {
	p, _ := syscall.UTF16PtrFromString(s)
	return p
}
func warn(s string) {
	user.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(wide(s))), uintptr(unsafe.Pointer(wide("HBYS F8"))), 48)
}

type trayIcon struct {
	size                uint32
	window              uintptr
	id, flags, callback uint32
	icon                uintptr
	tip                 [128]uint16
	state, mask         uint32
	info                [256]uint16
	version             uint32
	title               [64]uint16
	infoFlags           uint32
	guid                [16]byte
	balloon             uintptr
}

func target(h uintptr) bool {
	var cls [128]uint16
	user.NewProc("GetClassNameW").Call(h, uintptr(unsafe.Pointer(&cls[0])), 128)
	if syscall.UTF16ToString(cls[:]) != "Chrome_WidgetWin_1" {
		return false
	}
	var title [512]uint16
	user.NewProc("GetWindowTextW").Call(h, uintptr(unsafe.Pointer(&title[0])), 512)
	return strings.HasPrefix(syscall.UTF16ToString(title[:]), "\u2060\u200b\u2060\u2060\u200b\u2060")
}

var found uintptr
var scan = syscall.NewCallback(func(h, unused uintptr) uintptr {
	visible, _, _ := user.NewProc("IsWindowVisible").Call(h)
	if visible != 0 && target(h) {
		if found != 0 {
			found = 0
			return 0
		}
		found = h
	}
	return 1
})

func activate() {
	found = 0
	user.NewProc("EnumWindows").Call(scan, 0)
	h := found
	if h == 0 {
		warn("Tek bir Hasta Kabul penceresi bulunamadı. Hasta Kabul sekmesini kendi Chrome penceresinde açık bırakın.")
		return
	}
	mini, _, _ := user.NewProc("IsIconic").Call(h)
	if mini != 0 {
		user.NewProc("ShowWindowAsync").Call(h, 9)
	}
	user.NewProc("SetForegroundWindow").Call(h)
	for i := 0; i < 20; i++ {
		time.Sleep(35 * time.Millisecond)
		active, _, _ := user.NewProc("GetForegroundWindow").Call()
		if active == h && target(h) {
			for _, key := range []uintptr{16, 17, 18, 91, 92} {
				state, _, _ := user.NewProc("GetAsyncKeyState").Call(key)
				if state&0x8000 != 0 {
					return
				}
			}
			// F24 is handled by the registration userscript. No clipboard or patient values.
			send := user.NewProc("keybd_event")
			send.Call(0x87, 0, 0, 0)
			send.Call(0x87, 0, 2, 0)
			return
		}
	}
	user.NewProc("MessageBeep").Call(48)
}
func main() {
	runtime.LockOSThread()
	hwnd, _, _ := user.NewProc("CreateWindowExW").Call(0, uintptr(unsafe.Pointer(wide("STATIC"))), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
	if hwnd == 0 {
		warn("Pencere oluşturulamadı.")
		return
	}
	defer user.NewProc("DestroyWindow").Call(hwnd)
	icon, _, _ := user.NewProc("LoadIconW").Call(0, 32516)
	const trayEvent = 0x8001
	data := trayIcon{window: hwnd, id: 1, flags: 7, callback: trayEvent, icon: icon}
	data.size = uint32(unsafe.Sizeof(data))
	copy(data.tip[:], syscall.StringToUTF16("HBYS F8 • Sağ tık: Kapat"))
	notify := shell.NewProc("Shell_NotifyIconW")
	tray := func(action uintptr) bool {
		ok, _, _ := notify.Call(action, uintptr(unsafe.Pointer(&data)))
		return ok != 0
	}
	restart, _, _ := user.NewProc("RegisterWindowMessageW").Call(uintptr(unsafe.Pointer(wide("TaskbarCreated"))))
	var original uintptr
	callback := syscall.NewCallback(func(window, msg, w, l uintptr) uintptr {
		switch msg {
		case 0x0312: // WM_HOTKEY
			activate()
			return 0
		case trayEvent:
			switch l {
			case 0x202: // WM_LBUTTONUP
				warn("F8 ile Hasta Kabul açılır. Sağ tık ile yardımcı kapanır.")
			case 0x205: // WM_RBUTTONUP
				user.NewProc("PostQuitMessage").Call(0)
			}
			return 0
		case restart:
			if !tray(0) {
				user.NewProc("PostQuitMessage").Call(0)
			}
			return 0
		}
		result, _, _ := user.NewProc("CallWindowProcW").Call(original, window, msg, w, l)
		return result
	})
	const windowProcIndex = ^uintptr(3)
	original, _, _ = user.NewProc("SetWindowLongPtrW").Call(hwnd, windowProcIndex, callback)
	if original == 0 || !tray(0) {
		warn("Bildirim simgesi oluşturulamadı.")
		return
	}
	defer tray(2)
	ok, _, _ := user.NewProc("RegisterHotKey").Call(hwnd, 1, 0x4000, 0x77)
	if ok == 0 {
		warn("F8 kullanımda. Yardımcı zaten açık olabilir.")
		return
	}
	defer user.NewProc("UnregisterHotKey").Call(hwnd, 1)
	var messageBuffer [6]uintptr
	for {
		ok, _, _ := user.NewProc("GetMessageW").Call(uintptr(unsafe.Pointer(&messageBuffer)), 0, 0, 0)
		if int32(ok) <= 0 {
			return
		}
		user.NewProc("DispatchMessageW").Call(uintptr(unsafe.Pointer(&messageBuffer)))
	}
}
