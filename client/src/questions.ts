// Örnek soru havuzu.
//
// Buradaki her soru bilgi bankasında (backend/knowledge_base/) gerçek arama + /api/chat ile denendi:
// hiçbiri reddedilmedi, hepsi kaynak sayfalı cevap döndü (en yakın parça benzerliği ≈ 0,76–0,84).
// Yorumlardaki sayfalar cevabın dayandığı kılavuz sayfalarıdır.
//
// Yeni soru eklerken kılavuzda gerçekten geçen kod/program/model adlarını kullanın ve soruyu denemeden
// eklemeyin. Dikkat: aynı kod cihaza göre farklı anlama gelir (ör. LC: bulaşıkta sızıntı, çamaşırda
// boşaltma hortumu; 4C yalnızca bulaşık makinesi kodudur), bu yüzden soruda cihazı belirtin.

export type CategoryId = 'errors' | 'care' | 'programs' | 'compare'

export type Category = {
  id: CategoryId
  title: string
  description: string
  questions: readonly string[]
}

const ERRORS = [
  'Bulaşık makinemin ekranında 4C kodu görünüyor, ne yapmalıyım?', // Bulaşık s. 54 (su besleme)
  'Bulaşık makinesi 1C hata kodu veriyor, nasıl çözebilirim?', // Bulaşık s. 54 (düşük su seviyesi)
  'Bulaşık makinesinde LC kodu ne anlama geliyor?', // Bulaşık s. 54 (sızıntı kontrolü)
  'Bulaşık makinemde 3C kodu çıkıyor, ne yapmalıyım?', // Bulaşık s. 54 (yıkama pompası)
  'Çamaşır makinemde LC bilgi kodu görünüyor, ne yapmalıyım?', // Çamaşır s. 66 (boşaltma hortumu)
  'Çamaşır makinesinde OC kodu ne anlama geliyor?', // Çamaşır s. 66 (su taşması)
  'Çamaşır makinemde "Boşaltma filtresini temizle" mesajı çıkıyor, ne yapmalıyım?', // Çamaşır s. 57-58
  'Çamaşır makinesinde "Su kaynağı musluklarını kontrol edin ve yeniden başlatın" uyarısı neden çıkar?', // Çamaşır s. 61, 65
] as const

const CARE = [
  'Bulaşık makinesinde tuz, parlatıcı ayarı ve filtre temizliği nasıl yapılır?', // Bulaşık s. 8, 33-34, 48, 52
  'Bulaşık makinesinin filtresi ne sıklıkla ve nasıl temizlenir?', // Bulaşık s. 48-49
  'Bulaşık makinesinin parlatıcı haznesi nasıl doldurulur?', // Bulaşık s. 33
  'Çamaşır makinesinin kalıntı filtresi nasıl temizlenir?', // Çamaşır s. 57-58
  'Çamaşır makinesinin su hortumundaki tel filtre nasıl temizlenir?', // Çamaşır s. 56
  'Temiz Kazan programı ne sıklıkla çalıştırılmalı?', // Çamaşır s. 54
  'Buzdolabının su filtresi nasıl değiştirilir?', // Buzdolabı s. 71-72
  'Buzdolabı ilk kurulumda nasıl çalıştırılır ve önerilen sıcaklık nedir?', // Buzdolabı s. 40
] as const

const PROGRAMS = [
  'Çamaşır makinesinde günlük ve yoğun kirli çamaşırlar için hangi programı seçmeliyim?', // Çamaşır s. 41
  'Çamaşır makinesinde Hızlı Yıkama 15dk programında en fazla ne kadar çamaşır yıkanabilir?', // Çamaşır s. 41
  'Yünlü giysiler için hangi çamaşır programını kullanmalıyım?', // Çamaşır s. 42
  'Bebek giysileri için hangi çamaşır makinesi programı uygundur?', // Çamaşır s. 42
  'Bulaşık makinesinde çok kirli tencere ve tavalar için hangi program seçilmeli?', // Bulaşık s. 43-44
  'Bulaşık makinesinde OTO ve EKO programları arasındaki fark nedir?', // Bulaşık s. 43, 55
  'Bulaşık makinesindeki Hijyen Artı seçeneği ne işe yarar?', // Bulaşık s. 41-42
  'Gecikmeli Başlatma ile bulaşık makinesi programı en fazla kaç saat ertelenebilir?', // Bulaşık s. 45
] as const

const COMPARE = [
  'WD18DB8995BZ ve WD11DG5B15BB kurutmalı çamaşır makinelerinin yıkama ve kurutma kapasiteleri arasındaki farklar nelerdir?', // Katalog s. 18
  'Kurutmalı çamaşır makinesi modellerinin kapasite ve enerji sınıflarını karşılaştırır mısın?', // Katalog s. 18, 20
  'EcoBubble teknolojisi hangi çamaşır makinesi modellerinde var?', // Katalog s. 13-19
  'Bespoke AI çamaşır makinelerinde AI Ecobubble ve Quick Drive teknolojileri ne sağlar?', // Katalog s. 13
  'RF71DG90BESL ve RM90F66CEWTR buzdolaplarının hacim ve özellik farkları nelerdir?', // Katalog s. 2
  'RB58DS75EWW ve RB50DG601EB1 alttan donduruculu buzdolaplarını karşılaştırır mısın?', // Katalog s. 5
  'DW60A8050FS ve DW60DG560FWQ bulaşık makinelerinin enerji sınıfı ve ses seviyesi farkları nelerdir?', // Katalog s. 21
  '14 kişilik yıkama kapasiteli bulaşık makinesi modelleri hangileri?', // Katalog s. 21-22
] as const

export const CATEGORIES: readonly Category[] = [
  { id: 'errors', title: 'Hata Kodları', description: 'Ekrandaki kodlar ve uyarılar', questions: ERRORS },
  { id: 'care', title: 'Kurulum & Bakım', description: 'Filtre, tuz, parlatıcı ve ilk kurulum', questions: CARE },
  { id: 'programs', title: 'Program Seçimi', description: 'Doğru yıkama programı ve seçenekler', questions: PROGRAMS },
  { id: 'compare', title: 'Ürün Karşılaştırma', description: 'Model, kapasite ve teknoloji farkları', questions: COMPARE },
]

// Varsayılan karşılama ekranı: her kategoriden ikişer soru.
export const FEATURED_QUESTIONS: readonly string[] = [
  ERRORS[0],
  ERRORS[4],
  CARE[2],
  CARE[6],
  PROGRAMS[0],
  PROGRAMS[4],
  COMPARE[2],
  COMPARE[4],
]
