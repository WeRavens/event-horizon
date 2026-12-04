// ============================================================================
// EVENT HORIZON — EXCLUSIVE COSMIC & ASTRONOMY MISSION PACK (ID + EN)
// ============================================================================

const SPACE_PACK_ID = [
  {
    id: "space-moons-id",
    title: "Sebutkan nama bulan (satelit alami) di Tata Surya!",
    theme: "space",
    hint: "Dari Bulan milik Bumi hingga satelit es Jupiter, Saturnus, Uranus, atau Neptunus.",
    answers: [
      { name: "Bulan", aliases: ["moon", "luna"], score: 10, fact: "Satu-satunya benda langit selain Bumi yang pernah dipijak langsung oleh manusia." },
      { name: "Titan", aliases: [], score: 34, fact: "Bulan terbesar Saturnus yang memiliki atmosfer tebal dan danau metana cair." },
      { name: "Europa", aliases: [], score: 42, fact: "Di bawah kerak es Europa tersimpan lautan air asin raksasa yang berpotensi mendukung kehidupan." },
      { name: "Ganymede", aliases: ["ganimede"], score: 48, fact: "Bulan terbesar di seluruh Tata Surya—bahkan lebih besar daripada planet Merkurius." },
      { name: "Io", aliases: [], score: 56, fact: "Objek paling aktif secara vulkanik di Tata Surya dengan lebih dari 400 gunung berapi aktif." },
      { name: "Phobos", aliases: ["fobos"], score: 54, fact: "Bulan Mars yang mengorbit sangat dekat hingga terbit di barat dan terbenam di timur." },
      { name: "Deimos", aliases: [], score: 62, fact: "Bulan kecil Mars yang lebarnya hanya sekitar 12 kilometer." },
      { name: "Callisto", aliases: ["kalisto"], score: 68, fact: "Permukaan Callisto adalah salah satu yang paling tua dan paling penuh kawah di Tata Surya." },
      { name: "Enceladus", aliases: ["enseladus"], score: 74, fact: "Menyemburkan geyser uap air dan partikel es ratusan kilometer ke luar angkasa." },
      { name: "Triton", aliases: [], score: 78, fact: "Mengorbit Neptunus secara berlawanan arah (retrograde), tanda kuat ia berasal dari Sabuk Kuiper." },
      { name: "Charon", aliases: ["kharon"], score: 82, fact: "Begitu besar dibanding Pluto sehingga keduanya saling mengorbit titik pusat di ruang kosong." },
      { name: "Miranda", aliases: [], score: 90, fact: "Bulan Uranus dengan tebing es Verona Rupes setinggi 20 km—tertinggi di Tata Surya." },
      { name: "Iapetus", aliases: [], score: 93, fact: "Memiliki dua belahan warna kontras ekstrem—satu sisi gelap seperti arang, sisi lain seputih salju." },
      { name: "Hyperion", aliases: [], score: 96, fact: "Berbentuk tidak beraturan seperti spons dan berotasi secara kacau (chaotic rotation)." }
    ]
  },
  {
    id: "space-phenomena-id",
    title: "Sebutkan benda atau fenomena luar angkasa!",
    theme: "space",
    hint: "Dari planet dan bintang hingga objek ekstrem seperti pulsar atau nebula.",
    answers: [
      { name: "Lubang Hitam", aliases: ["black hole", "blackhole"], score: 12, fact: "Gravitasinya begitu kuat sehingga cahaya pun tidak dapat lolos melewati event horizon." },
      { name: "Bintang", aliases: ["star", "matahari"], score: 10, fact: "Diperkirakan terdapat lebih dari 200 miliar triliun bintang di alam semesta teramati." },
      { name: "Planet", aliases: [], score: 12, fact: "Lebih dari 5.600 eksoplanet di luar Tata Surya telah dikonfirmasi astronom." },
      { name: "Meteor", aliases: ["bintang jatuh", "meteoroid", "meteorit"], score: 18, fact: "Batuan antariksa yang berpijar terang saat bergesekan dengan atmosfer Bumi." },
      { name: "Komet", aliases: ["comet"], score: 22, fact: "Ekor komet selalu menjauhi Matahari karena dorongan angin surya, bukan arah geraknya." },
      { name: "Galaksi", aliases: ["galaxy", "bima sakti"], score: 20, fact: "Galaksi Bima Sakti dan Andromeda diprediksi akan bertabrakan sekitar 4,5 miliar tahun lagi." },
      { name: "Supernova", aliases: [], score: 38, fact: "Ledakan akhir bintang masif yang menciptakan unsur berat seperti emas dan uranium." },
      { name: "Nebula", aliases: [], score: 42, fact: "Awan gas dan debu raksasa tempat bintang-bintang baru dilahirkan." },
      { name: "Gerhana", aliases: ["eclipse", "gerhana matahari", "gerhana bulan"], score: 30, fact: "Gerhana Matahari total terjadi karena diameter Matahari ~400x Bulan dan jaraknya pun ~400x lebih jauh." },
      { name: "Aurora", aliases: ["aurora borealis", "aurora australis"], score: 46, fact: "Tirai cahaya menari di langit kutub akibat partikel angin surya menabrak atmosfer." },
      { name: "Pulsar", aliases: ["bintang neutron", "neutron star"], score: 74, fact: "Bintang neutron berotasi super cepat yang memancarkan berkas radiasi bagai mercusuar kosmik." },
      { name: "Quasar", aliases: ["kuasar"], score: 82, fact: "Inti galaksi aktif super terang yang ditenagai lubang hitam supermasif pemakan materi." },
      { name: "Magnetar", aliases: [], score: 91, fact: "Bintang neutron dengan medan magnet triliunan kali lebih kuat dari magnet Bumi." },
      { name: "Lensa Gravitasi", aliases: ["gravitational lensing", "cincin einstein"], score: 95, fact: "Massa galaksi raksasa dapat melengkungkan ruang-waktu hingga membelokkan cahaya galaksi di belakangnya." }
    ]
  },
  {
    id: "space-missions-id",
    title: "Sebutkan nama misi, wahana, atau teleskop antariksa!",
    theme: "space",
    hint: "Contoh: misi pendaratan Bulan, rover Mars, satelit, atau teleskop luar angkasa.",
    answers: [
      { name: "Apollo 11", aliases: ["apollo"], score: 14, fact: "Misi NASA tahun 1969 yang pertama kali mendaratkan manusia di permukaan Bulan." },
      { name: "Hubble", aliases: ["teleskop hubble", "hubble space telescope"], score: 22, fact: "Mengorbit Bumi sejak 1990 dan telah mengambil lebih dari 1,5 juta pengamatan kosmos." },
      { name: "ISS", aliases: ["international space station", "stasiun luar angkasa internasional"], score: 26, fact: "Mengelilingi Bumi setiap 90 menit dengan kecepatan sekitar 28.000 km/jam." },
      { name: "James Webb", aliases: ["jwst", "webb", "teleskop james webb"], score: 32, fact: "Mengamati alam semesta dalam spektrum inframerah dari titik Lagrange L2 sejauh 1,5 juta km." },
      { name: "Voyager 1", aliases: ["voyager", "voyager 2"], score: 38, fact: "Objek buatan manusia terjauh dari Bumi, kini melaju di ruang antarbintang." },
      { name: "Sputnik 1", aliases: ["sputnik"], score: 44, fact: "Satelit buatan pertama di dunia yang diluncurkan Uni Soviet pada 4 Oktober 1957." },
      { name: "Curiosity", aliases: ["rover curiosity"], score: 52, fact: "Rover Mars seukuran mobil yang telah menjelajahi Kawah Gale sejak 2012." },
      { name: "Perseverance", aliases: ["rover perseverance"], score: 58, fact: "Membawa helikopter mini Ingenuity yang melakukan penerbangan bertenaga pertama di planet lain." },
      { name: "Artemis", aliases: ["artemis 1", "artemis 2"], score: 56, fact: "Program antariksa modern NASA untuk membawa manusia kembali ke Bulan." },
      { name: "New Horizons", aliases: [], score: 74, fact: "Wahana pertama yang terbang melintasi Pluto dan memotret dataran berbentuk hati Tombaugh Regio." },
      { name: "Cassini", aliases: ["cassini huygens", "huygens"], score: 76, fact: "Mengorbit Saturnus selama 13 tahun sebelum sengaja menyelam ke atmosfernya pada 2017." },
      { name: "Parker Solar Probe", aliases: ["parker"], score: 84, fact: "Wahana tercepat buatan manusia yang menyelam langsung menembus korona Matahari." },
      { name: "Rosetta", aliases: ["philae"], score: 88, fact: "Wahana ESA yang berhasil mendaratkan modul Philae di permukaan sebuah komet." },
      { name: "Hayabusa2", aliases: ["hayabusa"], score: 92, fact: "Misi Jepang (JAXA) yang berhasil membawa pulang sampel batuan asteroid Ryugu ke Bumi." },
      { name: "Satelit Palapa", aliases: ["palapa", "palapa a1"], score: 72, fact: "Diluncurkan pada 1976, menjadikan Indonesia negara ketiga di dunia yang mengoperasikan satelit domestik." }
    ]
  },
  {
    id: "space-constellations-id",
    title: "Sebutkan nama bintang atau rasi bintang terkenal!",
    theme: "space",
    hint: "Boleh nama bintang terang, rasi zodiak, atau rasi navigasi langit malam.",
    answers: [
      { name: "Orion", aliases: ["waluku", "bintang waluku"], score: 18, fact: "Mudah dikenali lewat tiga bintang sejajar Sabuk Orion dan menjadi penanda musim tanam tradisional." },
      { name: "Sirius", aliases: [], score: 24, fact: "Bintang paling terang di langit malam Bumi, berjarak sekitar 8,6 tahun cahaya." },
      { name: "Polaris", aliases: ["bintang utara", "north star"], score: 28, fact: "Berada hampir tepat di atas sumbu Kutub Utara sehingga menjadi kompas alami pelaut." },
      { name: "Scorpius", aliases: ["scorpio", "kalajengking"], score: 26, fact: "Rasi bintang berbentuk kalajengking yang memiliki bintang raksasa merah Antares." },
      { name: "Ursa Major", aliases: ["biduk", "big dipper", "beruang besar"], score: 38, fact: "Memuat asterisme Big Dipper yang ujungnya selalu menunjuk ke arah Polaris." },
      { name: "Betelgeuse", aliases: [], score: 54, fact: "Bintang superraksasa merah di bahu Orion yang diameternya ratusan kali Matahari." },
      { name: "Proxima Centauri", aliases: ["alpha centauri", "centauri"], score: 56, fact: "Bintang terdekat dari Matahari dengan jarak sekitar 4,24 tahun cahaya." },
      { name: "Vega", aliases: [], score: 62, fact: "Salah satu sudut Segitiga Musim Panas dan akan menjadi Bintang Utara sekitar 12.000 tahun lagi." },
      { name: "Crux", aliases: ["pari", "gubuk penceng", "southern cross"], score: 64, fact: "Rasi Salib Selatan (Gubuk Penceng) yang menjadi penunjuk arah selatan bagi pelaut Nusantara." },
      { name: "Cassiopeia", aliases: ["kasiopeia"], score: 68, fact: "Rasi bintang berbentuk huruf W atau M yang mencolok di langit belahan utara." },
      { name: "Rigel", aliases: [], score: 74, fact: "Superraksasa biru di kaki Orion yang sinarnya puluhan ribu kali lebih terang daripada Matahari." },
      { name: "Antares", aliases: [], score: 78, fact: "Namanya berarti 'saingan Mars' karena warna merah menyalanya sering mengecoh pengamat." },
      { name: "Canopus", aliases: [], score: 86, fact: "Bintang paling terang kedua di langit malam dan sering dipakai sensor navigasi pesawat antariksa." },
      { name: "UY Scuti", aliases: ["stephenson 2 18"], score: 94, fact: "Salah satu bintang hiperraksasa terbesar yang pernah ditemukan manusia." }
    ]
  }
];

const SPACE_PACK_EN = [
  {
    id: "space-moons-en",
    title: "Name a natural moon in our Solar System!",
    theme: "space",
    hint: "From Earth's Moon to the icy worlds orbiting Jupiter, Saturn, Uranus, or Neptune.",
    answers: [
      { name: "The Moon", aliases: ["moon", "luna"], score: 10, fact: "The only celestial body beyond Earth where humans have walked." },
      { name: "Titan", aliases: [], score: 34, fact: "Saturn's largest moon, featuring a thick nitrogen atmosphere and liquid methane lakes." },
      { name: "Europa", aliases: [], score: 42, fact: "Hides a vast salty subsurface ocean beneath its cracked icy shell." },
      { name: "Ganymede", aliases: [], score: 48, fact: "The largest moon in the Solar System—even larger than the planet Mercury." },
      { name: "Io", aliases: [], score: 56, fact: "The most volcanically active world in the Solar System with over 400 active volcanoes." },
      { name: "Phobos", aliases: [], score: 54, fact: "Orbits Mars so closely that it rises in the west and sets in the east." },
      { name: "Deimos", aliases: [], score: 62, fact: "Mars's tiny outer moon, measuring only about 12 kilometers across." },
      { name: "Callisto", aliases: [], score: 68, fact: "Has one of the oldest and most heavily cratered surfaces in the Solar System." },
      { name: "Enceladus", aliases: [], score: 74, fact: "Blasts tall geysers of water vapor and ice grains from its south polar cracks." },
      { name: "Triton", aliases: [], score: 78, fact: "Orbits Neptune backwards (retrograde), hinting it is a captured Kuiper Belt object." },
      { name: "Charon", aliases: [], score: 82, fact: "So large relative to Pluto that both orbit a shared barycenter in open space." },
      { name: "Miranda", aliases: [], score: 90, fact: "Home to Verona Rupes, a 20 km high ice cliff—the tallest known cliff in the Solar System." },
      { name: "Iapetus", aliases: [], score: 93, fact: "Famous for its dramatic two-tone yin-yang surface: one dark hemisphere, one bright snow-white." },
      { name: "Hyperion", aliases: [], score: 96, fact: "A sponge-like moon of Saturn that tumbles in chaotic, unpredictable rotation." }
    ]
  },
  {
    id: "space-phenomena-en",
    title: "Name a cosmic object or space phenomenon!",
    theme: "space",
    hint: "From stars and comets to extreme astrophysical objects like pulsars or magnetars.",
    answers: [
      { name: "Black Hole", aliases: ["blackhole", "singularity"], score: 12, fact: "A region of spacetime where gravity is so intense that nothing—not even light—can escape." },
      { name: "Star", aliases: ["sun"], score: 10, fact: "Roughly 200 billion trillion stars are estimated to shine in the observable universe." },
      { name: "Comet", aliases: [], score: 22, fact: "A comet's tail always points away from the Sun due to solar wind, not behind its path." },
      { name: "Meteor", aliases: ["shooting star", "meteorite", "asteroid"], score: 18, fact: "A streak of light produced when space debris vaporizes high in Earth's atmosphere." },
      { name: "Galaxy", aliases: ["milky way", "andromeda"], score: 20, fact: "The Milky Way and Andromeda galaxies are on a slow collision course 4.5 billion years away." },
      { name: "Supernova", aliases: [], score: 38, fact: "A titanic stellar explosion that forges heavy elements like gold and uranium." },
      { name: "Nebula", aliases: [], score: 42, fact: "Immense interstellar clouds of gas and dust where new stars are born." },
      { name: "Aurora", aliases: ["aurora borealis", "northern lights"], score: 46, fact: "Glowing curtains in polar skies triggered when solar wind hits Earth's magnetosphere." },
      { name: "Eclipse", aliases: ["solar eclipse", "lunar eclipse"], score: 30, fact: "Total solar eclipses happen because the Sun is ~400x wider than the Moon and ~400x farther away." },
      { name: "Pulsar", aliases: ["neutron star"], score: 74, fact: "A rapidly spinning neutron star sweeping beams of radiation across space like a lighthouse." },
      { name: "Quasar", aliases: [], score: 82, fact: "A dazzling active galactic core powered by a supermassive black hole devouring gas." },
      { name: "Magnetar", aliases: [], score: 91, fact: "An ultra-magnetized neutron star whose field is trillions of times stronger than Earth's." },
      { name: "Gravitational Lensing", aliases: ["einstein ring"], score: 95, fact: "Massive galaxy clusters warp spacetime so much that they bend and magnify light behind them." }
    ]
  },
  {
    id: "space-missions-en",
    title: "Name a famous space mission, probe, or space telescope!",
    theme: "space",
    hint: "Moon landings, Mars rovers, deep-space probes, or orbital observatories.",
    answers: [
      { name: "Apollo 11", aliases: ["apollo"], score: 14, fact: "The historic 1969 NASA mission that first landed humans on the Moon." },
      { name: "Hubble", aliases: ["hubble space telescope"], score: 22, fact: "Has orbited Earth since 1990 and delivered over 1.5 million cosmic observations." },
      { name: "ISS", aliases: ["international space station"], score: 26, fact: "Orbits Earth every 90 minutes at roughly 28,000 kilometers per hour." },
      { name: "James Webb", aliases: ["jwst", "webb telescope"], score: 32, fact: "Observes the early universe in infrared light from 1.5 million km away at Lagrange point L2." },
      { name: "Voyager 1", aliases: ["voyager", "voyager 2"], score: 38, fact: "The farthest human-made object from Earth, cruising through interstellar space." },
      { name: "Sputnik 1", aliases: ["sputnik"], score: 44, fact: "Earth's first artificial satellite, launched on October 4, 1957." },
      { name: "Curiosity", aliases: ["curiosity rover"], score: 52, fact: "A nuclear-powered car-sized rover exploring Mars's Gale Crater since 2012." },
      { name: "Perseverance", aliases: ["perseverance rover"], score: 58, fact: "Carried the Ingenuity helicopter, achieving the first powered flight on another planet." },
      { name: "New Horizons", aliases: [], score: 74, fact: "Performed the first flyby of Pluto, revealing its nitrogen-ice heart Tombaugh Regio." },
      { name: "Cassini", aliases: ["cassini huygens", "huygens"], score: 76, fact: "Studied Saturn and its moons for 13 years before plunging into the ringed giant in 2017." },
      { name: "Parker Solar Probe", aliases: ["parker"], score: 84, fact: "The fastest spacecraft ever built, flying directly through the Sun's scorching corona." },
      { name: "Rosetta", aliases: ["philae"], score: 88, fact: "ESA's mission that achieved the first soft landing on a comet's nucleus." },
      { name: "Hayabusa2", aliases: ["hayabusa"], score: 92, fact: "JAXA's mission that returned pristine asteroid samples from Ryugu back to Earth." }
    ]
  },
  {
    id: "space-constellations-en",
    title: "Name a famous star or constellation!",
    theme: "space",
    hint: "Bright night-sky stars, zodiac constellations, or classic navigator patterns.",
    answers: [
      { name: "Orion", aliases: ["orion's belt"], score: 18, fact: "Recognized worldwide by the three aligned stars of Orion's Belt." },
      { name: "Sirius", aliases: ["dog star"], score: 24, fact: "The brightest star in Earth's night sky, located just 8.6 light-years away." },
      { name: "Polaris", aliases: ["north star"], score: 28, fact: "Sits nearly directly above Earth's North Pole, guiding navigators for centuries." },
      { name: "Ursa Major", aliases: ["big dipper"], score: 36, fact: "Contains the Big Dipper asterism whose pointer stars aim straight toward Polaris." },
      { name: "Scorpius", aliases: ["scorpio"], score: 30, fact: "A sweeping scorpion-shaped constellation anchored by the red supergiant Antares." },
      { name: "Betelgeuse", aliases: [], score: 54, fact: "A massive red supergiant on Orion's shoulder hundreds of times wider than our Sun." },
      { name: "Proxima Centauri", aliases: ["alpha centauri"], score: 56, fact: "The closest known star to our Solar System at 4.24 light-years away." },
      { name: "Vega", aliases: [], score: 62, fact: "A brilliant blue-white star that will become Earth's North Star in about 12,000 years." },
      { name: "Cassiopeia", aliases: [], score: 66, fact: "Forms an unmistakable 'W' or 'M' shape high in the northern sky." },
      { name: "Crux", aliases: ["southern cross"], score: 68, fact: "The smallest of all 88 official constellations, yet a vital Southern Hemisphere compass." },
      { name: "Rigel", aliases: [], score: 74, fact: "A luminous blue supergiant in Orion shining tens of thousands of times brighter than the Sun." },
      { name: "Canopus", aliases: [], score: 86, fact: "The second-brightest night star, often used by spacecraft star-trackers for navigation." },
      { name: "UY Scuti", aliases: ["stephenson 2-18"], score: 94, fact: "One of the largest hypergiant stars ever measured by astronomers." }
    ]
  }
];

module.exports = { SPACE_PACK_ID, SPACE_PACK_EN };
