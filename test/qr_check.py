# QR encoder check: python3 test/qr_check.py (needs opencv-python). Encodes many strings with public/lib/qr.js and decodes them with OpenCV.
import json, subprocess, cv2, numpy as np, random, string
random.seed(1)
tests=[("https://events.minirockrumble.com/#/c/contest-44y3fh/ck/Abc123XYZ","M"),("hello","L"),("A","H")]
for n in [10,30,60,90,120,200,300,500]:
    for e in "LMQH":
        tests.append(("".join(random.choice(string.ascii_letters+string.digits+"/:.#-_") for _ in range(n)),e))
tests.append(("Ünïcødé ✓ check-in","M"))
out=json.loads(subprocess.check_output(["node","test/qrdump.mjs",json.dumps(tests)]))
det=cv2.QRCodeDetectorAruco() if hasattr(cv2,"QRCodeDetectorAruco") else cv2.QRCodeDetector(); ok=0; fails=[]
for (t,e),m in zip(tests,out):
    a=np.array([[0 if ch=='1' else 255 for ch in r] for r in m],dtype=np.uint8)
    a=np.pad(a,4,constant_values=255); a=cv2.resize(a,(a.shape[1]*8,a.shape[0]*8),interpolation=cv2.INTER_NEAREST)
    val,_,_=det.detectAndDecode(a)
    if val==t: ok+=1
    else: fails.append((len(t),e,len(m),val[:20]))
print("decoded", ok, "of", len(tests)); print("fails", fails[:10])
