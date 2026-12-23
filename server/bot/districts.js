// The districts an applicant chooses from, by state. Names follow Wikipedia's lists of districts of Karnataka (31),
// Andhra Pradesh (28, with Markapuram and Polavaram from 31 December 2025) and Telangana (33), read on 19 December 2026.
// A recently renamed district also shows its earlier name.
const list = s => s.split(',').map(x => x.trim());
export const DISTRICTS = {
  KA: list('Bagalkote, Ballari, Belagavi, Bengaluru North (Rural), Bengaluru South (Ramanagara), Bengaluru Urban, Bidar, Chamarajanagar, Chikkaballapura, Chikkamagaluru, Chitradurga, Dakshina Kannada, Davanagere, Dharwad, Gadag, Hassan, Haveri, Kalaburagi, Kodagu, Kolar, Koppal, Mandya, Mysuru, Raichur, Shivamogga, Tumakuru, Udupi, Uttara Kannada, Vijayanagara, Vijayapura, Yadgir'),
  AP: list('Alluri Sitharama Raju, Anakapalli, Ananthapuramu, Annamayya, Bapatla, Chittoor, East Godavari, Eluru, Guntur, Kakinada, Konaseema, Krishna, Kurnool, Markapuram, Nandyal, Nellore, NTR, Palnadu, Parvathipuram Manyam, Polavaram, Prakasam, Sri Sathya Sai, Srikakulam, Tirupati, Visakhapatnam, Vizianagaram, West Godavari, YSR Kadapa'),
  TG: list('Adilabad, Bhadradri Kothagudem, Hanumakonda, Hyderabad, Jagtial, Jangaon, Jayashankar Bhupalpally, Jogulamba Gadwal, Kamareddy, Karimnagar, Khammam, Kumuram Bheem Asifabad, Mahabubabad, Mahabubnagar, Mancherial, Medak, Medchal-Malkajgiri, Mulugu, Nagarkurnool, Nalgonda, Narayanpet, Nirmal, Nizamabad, Peddapalli, Rajanna Sircilla, Ranga Reddy, Sangareddy, Siddipet, Suryapet, Vikarabad, Wanaparthy, Warangal, Yadadri Bhuvanagiri')
};
