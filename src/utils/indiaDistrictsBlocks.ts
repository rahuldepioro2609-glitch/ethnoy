// District & Block master directory for NGO Job & Coordinator applications.
// Includes all 55 Madhya Pradesh districts with their administrative blocks/tehsils,
// plus major districts for neighboring states. Any unlisted state/district/block
// falls back cleanly to manual text entry.

export const MP_DISTRICTS_BLOCKS: Record<string, string[]> = {
  'Agar Malwa': ['Agar', 'Badod', 'Nalkheda', 'Susner'],
  'Alirajpur': ['Alirajpur', 'Bhabra (Chandra Shekhar Azad Nagar)', 'Jobat', 'Katthiwada', 'Sondwa', 'Udaigarh'],
  'Anuppur': ['Anuppur', 'Jaithari', 'Kotma', 'Pushprajgarh'],
  'Ashoknagar': ['Ashoknagar', 'Chanderi', 'Isagarh', 'Mungaoli'],
  'Balaghat': ['Baihar', 'Balaghat', 'Birsa', 'Katangi', 'Khairlanji', 'Kirnapur', 'Lalbarra', 'Lanji', 'Paraswada', 'Waraseoni'],
  'Barwani': ['Anjad', 'Barwani', 'Niwali', 'Pansemal', 'Pati', 'Rajpur', 'Sendhwa', 'Thikri'],
  'Betul': ['Amla', 'Athner', 'Betul', 'Bhainsdehi', 'Bhimpur', 'Chicholi', 'Ghoradongri', 'Multai', 'Prabhat Pattan', 'Shahpur'],
  'Bhind': ['Ater', 'Bhind', 'Gohad', 'Lahar', 'Mehgaon', 'Ron'],
  'Bhopal': ['Berasia', 'Phanda (Bhopal)'],
  'Burhanpur': ['Burhanpur', 'Khaknar'],
  'Chhatarpur': ['Bada Malhera', 'Baxwaha', 'Bijawar', 'Chhatarpur', 'Gaurihar', 'Laundi', 'Nowgong', 'Rajnagar'],
  'Chhindwara': ['Amarwara', 'Bichhua', 'Chhindwara', 'Chourai', 'Harrai', 'Jamai', 'Mohkhed', 'Parasia', 'Tamia'],
  'Damoh': ['Batiyagarh', 'Damoh', 'Hatta', 'Jabera', 'Patera', 'Pathariya', 'Tendukheda'],
  'Datia': ['Bhander', 'Datia', 'Seondha'],
  'Dewas': ['Bagli', 'Dewas', 'Kannod', 'Khategaon', 'Sonkatch', 'Tonk Khurd'],
  'Dhar': ['Badnawar', 'Bagh', 'Dahi', 'Dhar', 'Dharampuri', 'Gandhwani', 'Kukshi', 'Manawar', 'Nalchha', 'Nisarpur', 'Sardarpur', 'Tirla', 'Umarban'],
  'Dindori': ['Amarpur', 'Bajag', 'Dindori', 'Karanjiya', 'Mehandwani', 'Samnapur', 'Shahpura'],
  'Guna': ['Aron', 'Bamori', 'Chachoda', 'Guna', 'Raghogarh'],
  'Gwalior': ['Bhitarwar', 'Dabra', 'Ghatigaon', 'Morar'],
  'Harda': ['Harda', 'Khirkiya', 'Timarni'],
  'Indore': ['Depalpur', 'Indore', 'Mhow (Dr. Ambedkar Nagar)', 'Sanwer'],
  'Jabalpur': ['Jabalpur', 'Kundam', 'Majholi', 'Panagar', 'Patan', 'Shahpura', 'Sihora'],
  'Jhabua': ['Jhabua', 'Meghnagar', 'Petlawad', 'Rama', 'Ranapur', 'Thandla'],
  'Katni': ['Badwara', 'Bahoriband', 'Dhimarkheda', 'Katni (Murwara)', 'Rithi', 'Vijayraghavgarh'],
  'Khandwa': ['Baladi', 'Chhaigaon Makhan', 'Harsud', 'Khalwa', 'Khandwa', 'Pandhana', 'Punasa'],
  'Khargone': ['Barwah', 'Bhagwanpura', 'Bhikangaon', 'Gogawan', 'Kasrawad', 'Khargone', 'Maheshwar', 'Segaon', 'Ziranya'],
  'Maihar': ['Amarpatan', 'Maihar', 'Ramnagar'],
  'Mandla': ['Bichhiya', 'Bijadandi', 'Ghughari', 'Mandla', 'Mawai', 'Mohgaon', 'Nainpur', 'Narayanganj', 'Niwas'],
  'Mandsaur': ['Bhanpura', 'Garoth', 'Malhargarh', 'Mandsaur', 'Sitamau'],
  'Mauganj': ['Hanumana', 'Mauganj', 'Naigarhi'],
  'Morena': ['Ambah', 'Joura', 'Kailaras', 'Morena', 'Pahadgarh', 'Porsa', 'Sabalgarh'],
  'Narmadapuram': ['Babai (Makhan Nagar)', 'Bankhedi', 'Kesla', 'Narmadapuram', 'Pipariya', 'Seoni Malwa', 'Sohagpur'],
  'Narsinghpur': ['Babai Chichli', 'Chawarpatha', 'Gotegaon', 'Kareli', 'Narsinghpur', 'Sainkheda'],
  'Neemuch': ['Jawad', 'Manasa', 'Neemuch'],
  'Niwari': ['Niwari', 'Prithvipur'],
  'Pandhurna': ['Pandhurna', 'Sausar'],
  'Panna': ['Ajaygarh', 'Gunour', 'Panna', 'Pawai', 'Shahnagar'],
  'Raisen': ['Badi', 'Begamganj', 'Gairatganj', 'Obaidullaganj', 'Sanchi', 'Silwani', 'Udaipura'],
  'Rajgarh': ['Biaora', 'Khilchipur', 'Narsinghgarh', 'Rajgarh', 'Sarangpur', 'Zirapur'],
  'Ratlam': ['Alot', 'Bajna', 'Jaora', 'Piploda', 'Ratlam', 'Sailana'],
  'Rewa': ['Gangev', 'Jawa', 'Raipur Karchuliyan', 'Rewa', 'Sirmour', 'Teonthar'],
  'Sagar': ['Banda', 'Bina', 'Deori', 'Jaisinagar', 'Kesli', 'Khurai', 'Malthone', 'Rahatgarh', 'Rehli', 'Sagar', 'Shahgarh'],
  'Satna': ['Majhgawan', 'Nagod', 'Rampur Baghelan', 'Sohawal', 'Unchehara'],
  'Sehore': ['Ashta', 'Budhni', 'Ichhawar', 'Nasrullaganj (Bhairunda)', 'Sehore'],
  'Seoni': ['Barghat', 'Chhapara', 'Dhanora', 'Ghansor', 'Keolari', 'Kurai', 'Lakhnadon', 'Seoni'],
  'Shahdol': ['Beohari', 'Burhar', 'Gohparu', 'Jaisinghnagar', 'Sohagpur'],
  'Shajapur': ['Kalapipal', 'Moman Badodiya', 'Shajapur', 'Shujalpur'],
  'Sheopur': ['Karahal', 'Sheopur', 'Vijaypur'],
  'Shivpuri': ['Badarwas', 'Karera', 'Khaniadhana', 'Kolaras', 'Narwar', 'Pichhore', 'Pohari', 'Shivpuri'],
  'Sidhi': ['Kusmi', 'Majhauli', 'Rampur Naikin', 'Sidhi', 'Sihawal'],
  'Singrauli': ['Baidhan', 'Chitrangi', 'Deosar'],
  'Tikamgarh': ['Baldeogarh', 'Jatara', 'Palera', 'Tikamgarh'],
  'Ujjain': ['Badnagar', 'Ghatiya', 'Khachrod', 'Mahidpur', 'Tarana', 'Ujjain'],
  'Umaria': ['Karkeli', 'Manpur', 'Pali'],
  'Vidisha': ['Basoda (Ganj Basoda)', 'Gyaraspur', 'Kurwai', 'Lateri', 'Nateran', 'Sironj', 'Vidisha'],
};

export const OTHER_STATE_DISTRICTS: Record<string, string[]> = {
  'Uttar Pradesh': ['Agra', 'Aligarh', 'Ayodhya', 'Banda', 'Bareilly', 'Chitrakoot', 'Etawah', 'Firozabad', 'Gautam Buddha Nagar', 'Ghaziabad', 'Gorakhpur', 'Jhansi', 'Kanpur Nagar', 'Lalitpur', 'Lucknow', 'Mathura', 'Meerut', 'Mirzapur', 'Prayagraj', 'Varanasi'],
  'Rajasthan': ['Ajmer', 'Alwar', 'Banswara', 'Baran', 'Bharatpur', 'Bhilwara', 'Bikaner', 'Bundi', 'Chittorgarh', 'Dholpur', 'Jaipur', 'Jhalawar', 'Jodhpur', 'Karauli', 'Kota', 'Sawai Madhopur', 'Sikar', 'Udaipur'],
  'Maharashtra': ['Ahmednagar', 'Akola', 'Amravati', 'Chhatrapati Sambhajinagar', 'Jalgaon', 'Kolhapur', 'Mumbai', 'Nagpur', 'Nashik', 'Pune', 'Solapur', 'Thane', 'Wardha'],
  'Bihar': ['Araria', 'Bhagalpur', 'Bhojpur', 'Darbhanga', 'Gaya', 'Muzaffarpur', 'Nalanda', 'Patna', 'Purnia', 'Rohtas', 'Samastipur', 'Saran', 'Vaishali'],
  'Chhattisgarh': ['Balod', 'Bastar', 'Bilaspur', 'Dhamtari', 'Durg', 'Janjgir-Champa', 'Korba', 'Raigarh', 'Raipur', 'Rajnandgaon', 'Surguja'],
  'Gujarat': ['Ahmedabad', 'Anand', 'Bharuch', 'Bhavnagar', 'Dahod', 'Gandhinagar', 'Jamnagar', 'Mehsana', 'Rajkot', 'Surat', 'Vadodara'],
  'Delhi': ['Central Delhi', 'East Delhi', 'New Delhi', 'North Delhi', 'North East Delhi', 'North West Delhi', 'Shahdara', 'South Delhi', 'South East Delhi', 'South West Delhi', 'West Delhi'],
  'Haryana': ['Ambala', 'Faridabad', 'Gurugram', 'Hisar', 'Karnal', 'Kurukshetra', 'Panipat', 'Rohtak', 'Sonipat'],
};

export function getDistrictsForState(state: string): string[] {
  if (state === 'Madhya Pradesh') return Object.keys(MP_DISTRICTS_BLOCKS);
  return OTHER_STATE_DISTRICTS[state] ?? [];
}

export function getBlocksForDistrict(state: string, district: string): string[] {
  if (state === 'Madhya Pradesh') {
    return MP_DISTRICTS_BLOCKS[district] ?? [];
  }
  return [];
}
