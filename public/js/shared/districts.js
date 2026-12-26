// The districts of each state: applicants choose from them in the chat, and the admin page for villages, banks and government officers.
// Names follow Wikipedia's lists of districts of Karnataka (31),
// Andhra Pradesh (28, with Markapuram and Polavaram from 31 December 2025) and Telangana (33), read on 19 December 2026.
// A recently renamed district also shows its earlier name.
const list = s => s.split(',').map(x => x.trim());
export const DISTRICTS = {
  KA: list('Bagalkote, Ballari, Belagavi, Bengaluru North (Rural), Bengaluru South (Ramanagara), Bengaluru Urban, Bidar, Chamarajanagar, Chikkaballapura, Chikkamagaluru, Chitradurga, Dakshina Kannada, Davanagere, Dharwad, Gadag, Hassan, Haveri, Kalaburagi, Kodagu, Kolar, Koppal, Mandya, Mysuru, Raichur, Shivamogga, Tumakuru, Udupi, Uttara Kannada, Vijayanagara, Vijayapura, Yadgir'),
  AP: list('Alluri Sitharama Raju, Anakapalli, Ananthapuramu, Annamayya, Bapatla, Chittoor, East Godavari, Eluru, Guntur, Kakinada, Konaseema, Krishna, Kurnool, Markapuram, Nandyal, Nellore, NTR, Palnadu, Parvathipuram Manyam, Polavaram, Prakasam, Sri Sathya Sai, Srikakulam, Tirupati, Visakhapatnam, Vizianagaram, West Godavari, YSR Kadapa'),
  TG: list('Adilabad, Bhadradri Kothagudem, Hanumakonda, Hyderabad, Jagtial, Jangaon, Jayashankar Bhupalpally, Jogulamba Gadwal, Kamareddy, Karimnagar, Khammam, Kumuram Bheem Asifabad, Mahabubabad, Mahabubnagar, Mancherial, Medak, Medchal-Malkajgiri, Mulugu, Nagarkurnool, Nalgonda, Narayanpet, Nirmal, Nizamabad, Peddapalli, Rajanna Sircilla, Ranga Reddy, Sangareddy, Siddipet, Suryapet, Vikarabad, Wanaparthy, Warangal, Yadadri Bhuvanagiri')
};

/** Earlier names, short forms and common spellings, for places saved before the admin page had a list. */
const EARLIER = {
  KA: { Bagalkote: 'Bagalkot', Ballari: 'Bellary', Belagavi: 'Belgaum', 'Bengaluru North (Rural)': 'Bengaluru North, Bengaluru Rural, Bangalore North, Bangalore Rural', 'Bengaluru South (Ramanagara)': 'Bengaluru South, Bangalore South, Ramanagara, Ramanagaram, Ramanagar, Ramnagar',
    'Bengaluru Urban': 'Bengaluru, Bangalore, Bangalore Urban, Bengaluru City, Bangalore City', Chamarajanagar: 'Chamarajanagara, Chamrajnagar', Chikkaballapura: 'Chikkaballapur, Chikballapur, Chikballapura', Chikkamagaluru: 'Chikmagalur, Chickmagalur, Chikkamagalur', 'Dakshina Kannada': 'Dakshin Kannada, South Canara',
    Davanagere: 'Davangere', Kalaburagi: 'Gulbarga', Kodagu: 'Coorg', Mysuru: 'Mysore', Shivamogga: 'Shimoga', Tumakuru: 'Tumkur', 'Uttara Kannada': 'Uttar Kannada, North Canara', Vijayanagara: 'Vijayanagar', Vijayapura: 'Bijapur', Yadgir: 'Yadagiri, Yadgiri' },
  AP: { 'Alluri Sitharama Raju': 'Alluri Sitarama Raju, ASR', Anakapalli: 'Anakapalle', Ananthapuramu: 'Anantapur, Ananthapur, Anantapuram, Anantapuramu', Konaseema: 'Dr BR Ambedkar Konaseema', Nellore: 'Sri Potti Sriramulu Nellore, SPSR Nellore', 'Parvathipuram Manyam': 'Manyam, Parvathipuram',
    'Sri Sathya Sai': 'Sri Satya Sai', Visakhapatnam: 'Vizag, Vishakhapatnam', 'YSR Kadapa': 'Kadapa, Cuddapah, YSR' },
  TG: { 'Bhadradri Kothagudem': 'Kothagudem', Hanumakonda: 'Hanamkonda, Warangal Urban', Jagtial: 'Jagityal', Jangaon: 'Jangoan', 'Jayashankar Bhupalpally': 'Bhupalpally', 'Jogulamba Gadwal': 'Gadwal', 'Kumuram Bheem Asifabad': 'Komaram Bheem Asifabad, Komaram Bheem, Kumuram Bheem, Asifabad',
    Mahabubabad: 'Mahbubabad', Mahabubnagar: 'Mahbubnagar', 'Medchal-Malkajgiri': 'Medchal', 'Rajanna Sircilla': 'Sircilla', 'Ranga Reddy': 'RR', Warangal: 'Warangal Rural', 'Yadadri Bhuvanagiri': 'Yadadri, Bhuvanagiri, Bhongir' }
};
const plain = s => String(s || '').toLowerCase().replace(/\bdistrict\b/g, '').replace(/[^a-z0-9]/g, '');
const KNOWN = Object.fromEntries(Object.entries(DISTRICTS).map(([state, names]) => [state,
  new Map(names.flatMap(n => [n, ...(EARLIER[state][n] ? list(EARLIER[state][n]) : [])].map(x => [plain(x), n])))]));
/** The name in the list for a district however it was typed ("bangalore urban" is Bengaluru Urban), or null. */
export const knownDistrict = (state, typed) => KNOWN[state]?.get(plain(typed)) || null;
/** The same, but a name that is not in the list stays as it was typed. */
export const districtName = (state, typed) => knownDistrict(state, typed) || String(typed || '');
