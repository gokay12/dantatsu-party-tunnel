# Dantatsu Party Tunnel 🎧

Müziğe göre hareket eden 3D neon tünel. Partideki bütün ekranlarda açılır, kurulum gerektirmez.

**▶ Aç:** https://gokay12.github.io/dantatsu-party-tunnel/

## Nasıl kullanılır (her bilgisayarda 20 saniye)

1. Linki **Chrome** veya **Edge** ile aç.
2. **Müzik nereden?** → **Mikrofon** (laptop odadaki müziği dinler, kablo gerekmez).
3. **BAŞLAT**'a bas, mikrofon iznine **İzin ver** de.

Ekran tam ekrana geçer, bilgisayarın uykuya geçmesi engellenir. Bir kez açtıktan sonra internet kopsa da çalışır.

## İki görünüm + kumanda

- **1** → gökkuşağı renklerinde neon tünel, hızlı uçuş
- **2** → siyah üstüne siyah puma deseni, krom cybersigil desenleri, elmas parıltılar

**Kumanda:** https://gokay12.github.io/dantatsu-party-tunnel/kumanda.html
Telefonda aç, **1** veya **2**'ye bas. Partideki bütün ekranlar 1–2 saniye içinde aynı anda değişir. Logo da buradan açılıp kapanır.
Sonradan açılan ekran da son seçimi kendiliğinden alır. Ekranlarda isim yazmaz, sadece 1 / 2.

## Müziğe nasıl tepki veriyor?

- **Kick / bas vuruşu** → halkalarda ışık dalgası derinliğe akar, kamera ileri atılır, paneller yanar, logo atar.
- **Müzik yükselince (drop)** → tünel hızlanır, görüş açısı genişler, halkalar art arda yanıp söner.
- **Tizler** → kıvılcımlar ve şeritlerdeki ışıklar parlar.
- **BPM** kendiliğinden bulunur. Ses kesilirse tünel kendi 128 BPM ritmiyle akmaya devam eder, ekran asla ölü kalmaz.

## Kısayollar

| Tuş | İş |
|---|---|
| `F` / çift tık | Tam ekran |
| `M` | 1 ⇄ 2 (sadece o ekran — kumandaya ulaşılamazsa) |
| `L` | Logo aç / kapa |
| `↑` `↓` | Mikrofon hassasiyeti (vuruşları kaçırıyorsa ↑) |
| `B` veya `Boşluk` | Ritme elle tap (3–4 kez bas) |
| `H` | Bilgi paneli (BPM, ses seviyeleri, FPS) |
| `Esc` | Menüye dön |

## İpuçları

- **Vuruşları kaçırıyorsa:** laptopu hoparlöre biraz yaklaştır veya `↑` ile hassasiyeti artır. `H` panelinde **bas** çubuğunun kick'lerle zıpladığını görmelisin.
- **Müzik aynı bilgisayardan çalıyorsa:** **Bu bilgisayar**'ı seç. Windows'ta Chrome paylaşım penceresinde *Tüm ekran* + **Sistem sesini paylaş** kutusunu işaretle. Mac'te sadece bir Chrome sekmesinin sesi paylaşılabilir (ör. YouTube / Spotify Web).
- **Ses yoksa:** **Otomatik** seç, tünel 128 BPM'de kendi kendine akar.
- Zayıf bilgisayarlarda çözünürlük kendiliğinden düşer, akıcılık korunur. 16:9, 21:9, dikey, hepsinde ekranı tam doldurur.
- Kumanda için ekranların internete bağlı olması gerekir (ücretsiz MQTT sunucuları: EMQX ve HiveMQ). İnternet yoksa ekranlar 1'de çalışmaya devam eder.
- **Uygulama gibi yükle:** Chrome adres çubuğundaki *Yükle* ikonuna bas, masaüstüne ikon gelir.

## Linkle ayar (opsiyonel)

Ayarları linke ekleyip her bilgisayarda aynı açılmasını sağlayabilirsin:

```
https://gokay12.github.io/dantatsu-party-tunnel/?logo=1&ses=mikrofon
```

- `logo` = `1` · `0`
- `ses` = `mikrofon` · `sistem` · `oto`
- `baslat=1` → menüyü atlar (tarayıcı izin verirse)

## Tam otomatik kiosk (opsiyonel)

Bilgisayar açılınca hiç tıklamadan başlasın istersen Chrome'u şöyle başlat:

**Windows** (kısayolun "Hedef" kısmına):
```
"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk --autoplay-policy=no-user-gesture-required --use-fake-ui-for-media-stream "https://gokay12.github.io/dantatsu-party-tunnel/?baslat=1&ses=mikrofon"
```

**Mac** (Terminal):
```
open -na "Google Chrome" --args --kiosk --autoplay-policy=no-user-gesture-required --use-fake-ui-for-media-stream "https://gokay12.github.io/dantatsu-party-tunnel/?baslat=1&ses=mikrofon"
```

`--use-fake-ui-for-media-stream` mikrofon iznini kendiliğinden verir. Bu yüzden bu kısayolu sadece parti bilgisayarlarında kullan. Çıkmak için `Alt+F4` (Windows) veya `⌘Q` (Mac).

---

Teknik: statik sayfa (WebGL2 + Web Audio), derleme adımı yok. `index.html` + `app.js` (ekran), `kumanda.html`, `remote.js` (kumanda bağlantısı), `config.js` (kanal ve varsayılan görünüm), `sw.js` (çevrimdışı). Yerelde denemek için klasörde `python3 -m http.server` çalıştır, `http://localhost:8000` adresini aç.
