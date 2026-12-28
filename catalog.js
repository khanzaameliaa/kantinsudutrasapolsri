const catalogData = {
  availableByDefault: true,
  removedTenantIds: ['t3', 't5', 't7', 't8', 't9', 't10'],
  tenantImages: {
    t1: 'logosotonaga.jpg',
    t2: 'jkm.jpg',
    t4: 'logopecelele.jpg',
    t6: 'doremi.jpg',
    t11: 'anekaminuman.jpg'
  },
  menuImages: {
    t1: {
      Nasi: 'Nasi-dibentuk-bulat.png',
      'Soto Ayam': 'soto-bang-naga.png',
      'Ayam Penyet Cabe Ijo': 'ayam-penyet-cabeijo.png',
      'Sate Telur Puyuh': 'sate-telur-puyuh.png',
      'Soto Daging': 'soto-daging.png',
      Perkedel: 'perkedel.png',
      'Soto Babat': 'babat.png',
      'Soto Telur': 'soto-telur.png',
      'Sop Ayam': 'sop-ayam.png',
      'Pindang Patin': 'pindang-patin.png',
      'Sop Daging': 'sop-daging.png',
      'Pindang Udang': 'pindang-udang.png'
    },
    t2: {
      'Cireng Kuah Keju (Isi 3)': 'cireng-keju.png',
      'Dimsum Keju (Isi 2)': 'dimsum-keju.png',
      'Kentang Goreng': 'kentang-goreng.png',
      Dimsum: 'Dimsum.png',
      'Sushi (Isi 5)': 'sushi.png',
      'Corndog Full Mozzarella': 'corndog-moz.png',
      'Cireng (Isi 3)': 'cireng.png',
      Burger: 'burger.png'
    },
    t4: {
      'Nasi Putih': 'nasi2.jpg',
      'Pecel Ayam': 'pecelayam.jpg',
      'Pecel Lele': 'pecellele.jpg',
      'Paket Komplit Lele': 'paketlele.jpg',
      'Paket Komplit Ayam': 'paketkomplitayam.jpg',
      'Paket Komplit Nila': 'nilakomplit.jpg',
      'Pecel Nila': 'pecelnila.jpg',
      'Ayam Saus Padang': 'ayamsauspadang.jpg',
      'Lele Saus Padang': 'lelesauspadang.jpg'
    },
    t6: {
      'Udang Keju': 'udangkeju.jpg',
      'Mie DoReMi - Manis Level 0-2': 'miedoremi.jpg',
      'Mie DoReMi - Manis Level 3-5': 'miedoremi.jpg',
      'Mie DoReMi - Asin Level 0-2': 'mieasin.jpg',
      'Kwetiau DoReMi - Manis Level 0-2': 'kwetiwau.jpg',
      'Kwetiau DoReMi - Asin Level 0-2': 'kwetiwau.jpg',
      'Kwetiau DoReMi - Manis Level 3-5': 'kwetiwau.jpg',
      'Kwetiau DoReMi - Asin Level 3-5': 'kwetiwau.jpg',
      Lumpia: 'lumpia.jpg',
      'Udang Rambutan': 'udangrambutan.jpg'
    },
    t11: {
      'Es Teh Manis': 'esteh,jpg.jpg',
      'Es Jeruk': 'esjeruk.jpg',
      'Thai Tea': 'thaitea.jpg',
      'Air Mineral': 'airmineral.jpg'
    }
  },
  options: {
    pedas: ['Level 0 (tidak pedas)', 'Level 1', 'Level 2', 'Level 3', 'Level 5'],
    es: ['Dingin / Es', 'Hangat', 'Less sugar'],
    saus: ['Saus sambal', 'Saus mayo', 'Tanpa saus']
  },
  tenants: [
    ['t1', 'Soto Bang Naga', [
      'Nasi|3000|Porsi nasi putih|',
      'Soto Ayam|13000|Soto ayam|',
      'Ayam Penyet Cabe Ijo|13000|Ayam penyet dengan cabe ijo|',
      'Sate Telur Puyuh|3000|Per tusuk|',
      'Soto Daging|18000|Soto daging|',
      'Perkedel|3000|Perkedel|',
      'Soto Babat|13000|Soto babat|',
      'Soto Telur|8000|Soto telur|',
      'Sop Ayam|12000|Sop ayam|',
      'Pindang Patin|12000|Pindang patin|',
      'Sop Daging|17000|Sop daging|',
      'Pindang Udang|30000|Pindang udang|'
    ]],
    ['t2', 'Jajan Kekinian Mommy', [
      'Cireng Kuah Keju (Isi 3)|8000|Isi 3|',
      'Dimsum Keju (Isi 2)|7000|Isi 2|',
      'Kentang Goreng|7000|Kentang goreng|',
      'Dimsum|7000|Dimsum|',
      'Sushi (Isi 5)|10000|Isi 5|',
      'Corndog Full Mozzarella|8000|Corndog full mozzarella|',
      'Cireng (Isi 3)|5000|Isi 3|',
      'Burger|6000|Burger|',
    ]],
    ['t4', 'Pecel Lele Ndeso', [
      'Nasi Putih|3000|Nasi putih|',
      'Pecel Ayam|12000|Pecel ayam|',
      'Pecel Lele|11000|Pecel lele|',
      'Paket Komplit Lele|17000|Paket komplit lele|',
      'Paket Komplit Ayam|18000|Paket komplit ayam|',
      'Paket Komplit Nila|19000|Paket komplit nila|',
      'Pecel Nila|13500|Pecel nila|',
      'Ayam Saus Padang|13000|Ayam saus Padang|',
      'Lele Saus Padang|12000|Lele saus Padang|',
    ]],
    ['t6', 'Pondok Do Re Mi', [
      'Udang Keju|3000|Udang keju|',
      'Mie DoReMi - Manis Level 0-2|13000|Rasa manis, level 0-2|',
      'Kwetiau DoReMi - Manis Level 0-2|15000|Rasa manis, level 0-2|',
      'Kwetiau DoReMi - Asin Level 0-2|15000|Rasa asin, level 0-2|',
      'Lumpia|3000|Lumpia|',
      'Mie DoReMi - Asin Level 0-2|13000|Rasa asin, level 0-2|',
      'Udang Rambutan|3000|Udang rambutan|',
      'Mie DoReMi - Manis Level 3-5|14000|Rasa manis, level 3-5|',
      'Kwetiau DoReMi - Manis Level 3-5|16000|Rasa manis, level 3-5|',
      'Kwetiau DoReMi - Asin Level 3-5|16000|Rasa asin, level 3-5|'
    ]],
    ['t11', 'Aneka Minuman', [
      'Es Teh Manis|4000|Es teh manis|',
      'Es Jeruk|5000|Es jeruk|',
      'Thai Tea|10000|Thai tea|',
      'Air Mineral|5000|Air mineral|'
    ]]
  ]
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = catalogData;
} else {
  window.KSR_CATALOG = catalogData;
}
