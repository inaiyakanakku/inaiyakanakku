/**
 * Comprehensive Indian Postal Pincode Lookup Service
 * Maps 6-digit Indian Postal PIN codes to their respective City / District and State.
 * Includes instant offline lookup across all Indian states and sorting hubs,
 * with optional online postal API enrichment when network is available.
 */

export interface PincodeInfo {
  city: string;
  state: string;
  district?: string;
  source?: 'local' | 'api';
}

// Prefix / Exact Range Mapping for Indian Postal Circles
const PIN_DIRECTORY: Array<{
  prefix: string | string[];
  city: string;
  state: string;
}> = [
  // --- Tamil Nadu (600xxx - 643xxx) & Puducherry (605xxx) ---
  { prefix: ['600'], city: 'Chennai', state: 'Tamil Nadu' },
  { prefix: ['601'], city: 'Tiruvallur', state: 'Tamil Nadu' },
  { prefix: ['602'], city: 'Kanchipuram', state: 'Tamil Nadu' },
  { prefix: ['603'], city: 'Chengalpattu', state: 'Tamil Nadu' },
  { prefix: ['604'], city: 'Tindivanam', state: 'Tamil Nadu' },
  { prefix: ['605'], city: 'Puducherry', state: 'Puducherry' },
  { prefix: ['606'], city: 'Tiruvannamalai', state: 'Tamil Nadu' },
  { prefix: ['607'], city: 'Cuddalore', state: 'Tamil Nadu' },
  { prefix: ['608'], city: 'Chidambaram', state: 'Tamil Nadu' },
  { prefix: ['609'], city: 'Mayiladuthurai', state: 'Tamil Nadu' },
  { prefix: ['610'], city: 'Thiruvarur', state: 'Tamil Nadu' },
  { prefix: ['611'], city: 'Nagapattinam', state: 'Tamil Nadu' },
  { prefix: ['612'], city: 'Kumbakonam', state: 'Tamil Nadu' },
  { prefix: ['613', '614'], city: 'Thanjavur', state: 'Tamil Nadu' },
  { prefix: ['620', '621'], city: 'Tiruchirappalli', state: 'Tamil Nadu' },
  { prefix: ['622'], city: 'Pudukkottai', state: 'Tamil Nadu' },
  { prefix: ['623'], city: 'Ramanathapuram', state: 'Tamil Nadu' },
  { prefix: ['624'], city: 'Dindigul', state: 'Tamil Nadu' },
  { prefix: ['625'], city: 'Madurai', state: 'Tamil Nadu' },
  { prefix: ['626'], city: 'Virudhunagar', state: 'Tamil Nadu' },
  { prefix: ['627'], city: 'Tirunelveli', state: 'Tamil Nadu' },
  { prefix: ['628'], city: 'Thoothukudi', state: 'Tamil Nadu' },
  { prefix: ['629'], city: 'Kanyakumari', state: 'Tamil Nadu' },
  { prefix: ['630'], city: 'Sivaganga', state: 'Tamil Nadu' },
  { prefix: ['631'], city: 'Ranipet', state: 'Tamil Nadu' },
  { prefix: ['632'], city: 'Vellore', state: 'Tamil Nadu' },
  { prefix: ['635'], city: 'Krishnagiri', state: 'Tamil Nadu' },
  { prefix: ['636'], city: 'Salem', state: 'Tamil Nadu' },
  { prefix: ['637'], city: 'Namakkal', state: 'Tamil Nadu' },
  { prefix: ['638'], city: 'Erode', state: 'Tamil Nadu' },
  { prefix: ['639'], city: 'Karur', state: 'Tamil Nadu' },
  { prefix: ['641'], city: 'Coimbatore', state: 'Tamil Nadu' },
  { prefix: ['642'], city: 'Pollachi', state: 'Tamil Nadu' },
  { prefix: ['643'], city: 'Nilgiris (Ooty)', state: 'Tamil Nadu' },

  // --- Karnataka (560xxx - 591xxx) ---
  { prefix: ['560'], city: 'Bengaluru', state: 'Karnataka' },
  { prefix: ['561', '562'], city: 'Bengaluru Rural', state: 'Karnataka' },
  { prefix: ['563'], city: 'Kolar', state: 'Karnataka' },
  { prefix: ['570', '571'], city: 'Mysuru', state: 'Karnataka' },
  { prefix: ['572'], city: 'Tumakuru', state: 'Karnataka' },
  { prefix: ['573'], city: 'Hassan', state: 'Karnataka' },
  { prefix: ['574', '575'], city: 'Mangaluru', state: 'Karnataka' },
  { prefix: ['576'], city: 'Udupi', state: 'Karnataka' },
  { prefix: ['577'], city: 'Shivamogga', state: 'Karnataka' },
  { prefix: ['580'], city: 'Hubballi-Dharwad', state: 'Karnataka' },
  { prefix: ['581'], city: 'Uttara Kannada', state: 'Karnataka' },
  { prefix: ['582'], city: 'Gadag', state: 'Karnataka' },
  { prefix: ['583'], city: 'Ballari', state: 'Karnataka' },
  { prefix: ['584'], city: 'Raichur', state: 'Karnataka' },
  { prefix: ['585'], city: 'Kalaburagi', state: 'Karnataka' },
  { prefix: ['586'], city: 'Vijayapura', state: 'Karnataka' },
  { prefix: ['587'], city: 'Bagalkote', state: 'Karnataka' },
  { prefix: ['590', '591'], city: 'Belagavi', state: 'Karnataka' },

  // --- Telangana & Andhra Pradesh (500xxx - 535xxx) ---
  { prefix: ['500'], city: 'Hyderabad', state: 'Telangana' },
  { prefix: ['501', '502'], city: 'Ranga Reddy', state: 'Telangana' },
  { prefix: ['503'], city: 'Nizamabad', state: 'Telangana' },
  { prefix: ['504'], city: 'Adilabad', state: 'Telangana' },
  { prefix: ['505'], city: 'Karimnagar', state: 'Telangana' },
  { prefix: ['506'], city: 'Warangal', state: 'Telangana' },
  { prefix: ['507'], city: 'Khammam', state: 'Telangana' },
  { prefix: ['508'], city: 'Nalgonda', state: 'Telangana' },
  { prefix: ['509'], city: 'Mahabubnagar', state: 'Telangana' },
  { prefix: ['515', '516'], city: 'Anantapur', state: 'Andhra Pradesh' },
  { prefix: ['517'], city: 'Tirupati', state: 'Andhra Pradesh' },
  { prefix: ['518'], city: 'Kurnool', state: 'Andhra Pradesh' },
  { prefix: ['520', '521'], city: 'Vijayawada', state: 'Andhra Pradesh' },
  { prefix: ['522', '523'], city: 'Guntur', state: 'Andhra Pradesh' },
  { prefix: ['524'], city: 'Nellore', state: 'Andhra Pradesh' },
  { prefix: ['530', '531'], city: 'Visakhapatnam', state: 'Andhra Pradesh' },
  { prefix: ['532'], city: 'Srikakulam', state: 'Andhra Pradesh' },
  { prefix: ['533'], city: 'Kakinada', state: 'Andhra Pradesh' },
  { prefix: ['534'], city: 'Eluru', state: 'Andhra Pradesh' },
  { prefix: ['535'], city: 'Vizianagaram', state: 'Andhra Pradesh' },

  // --- Kerala (670xxx - 695xxx) ---
  { prefix: ['670', '671'], city: 'Kannur', state: 'Kerala' },
  { prefix: ['673'], city: 'Kozhikode', state: 'Kerala' },
  { prefix: ['676'], city: 'Malappuram', state: 'Kerala' },
  { prefix: ['678', '679'], city: 'Palakkad', state: 'Kerala' },
  { prefix: ['680'], city: 'Thrissur', state: 'Kerala' },
  { prefix: ['682', '683'], city: 'Kochi (Ernakulam)', state: 'Kerala' },
  { prefix: ['685'], city: 'Idukki', state: 'Kerala' },
  { prefix: ['686'], city: 'Kottayam', state: 'Kerala' },
  { prefix: ['688', '689'], city: 'Alappuzha', state: 'Kerala' },
  { prefix: ['690', '691'], city: 'Kollam', state: 'Kerala' },
  { prefix: ['695'], city: 'Thiruvananthapuram', state: 'Kerala' },

  // --- Maharashtra & Goa (400xxx - 445xxx) ---
  { prefix: ['400', '401'], city: 'Mumbai', state: 'Maharashtra' },
  { prefix: ['402'], city: 'Raigad', state: 'Maharashtra' },
  { prefix: ['403'], city: 'Panaji', state: 'Goa' },
  { prefix: ['411', '412'], city: 'Pune', state: 'Maharashtra' },
  { prefix: ['413'], city: 'Solapur', state: 'Maharashtra' },
  { prefix: ['414'], city: 'Ahmednagar', state: 'Maharashtra' },
  { prefix: ['415'], city: 'Satara', state: 'Maharashtra' },
  { prefix: ['416'], city: 'Kolhapur', state: 'Maharashtra' },
  { prefix: ['421'], city: 'Thane / Kalyan', state: 'Maharashtra' },
  { prefix: ['422', '423'], city: 'Nashik', state: 'Maharashtra' },
  { prefix: ['424'], city: 'Dhule', state: 'Maharashtra' },
  { prefix: ['425'], city: 'Jalgaon', state: 'Maharashtra' },
  { prefix: ['431'], city: 'Chhatrapati Sambhajinagar', state: 'Maharashtra' },
  { prefix: ['440', '441'], city: 'Nagpur', state: 'Maharashtra' },
  { prefix: ['444'], city: 'Amravati', state: 'Maharashtra' },

  // --- Gujarat (360xxx - 396xxx) ---
  { prefix: ['380', '382'], city: 'Ahmedabad', state: 'Gujarat' },
  { prefix: ['382'], city: 'Gandhinagar', state: 'Gujarat' },
  { prefix: ['384', '385'], city: 'Mehsana', state: 'Gujarat' },
  { prefix: ['387', '388'], city: 'Anand', state: 'Gujarat' },
  { prefix: ['390', '391'], city: 'Vadodara', state: 'Gujarat' },
  { prefix: ['392'], city: 'Bharuch', state: 'Gujarat' },
  { prefix: ['395'], city: 'Surat', state: 'Gujarat' },
  { prefix: ['396'], city: 'Valsad', state: 'Gujarat' },
  { prefix: ['360'], city: 'Rajkot', state: 'Gujarat' },
  { prefix: ['361'], city: 'Jamnagar', state: 'Gujarat' },
  { prefix: ['362'], city: 'Junagadh', state: 'Gujarat' },
  { prefix: ['364'], city: 'Bhavnagar', state: 'Gujarat' },

  // --- Delhi (110xxx) ---
  { prefix: ['110'], city: 'New Delhi', state: 'Delhi' },

  // --- Rajasthan (301xxx - 345xxx) ---
  { prefix: ['302', '303'], city: 'Jaipur', state: 'Rajasthan' },
  { prefix: ['301'], city: 'Alwar', state: 'Rajasthan' },
  { prefix: ['305'], city: 'Ajmer', state: 'Rajasthan' },
  { prefix: ['311'], city: 'Bhilwara', state: 'Rajasthan' },
  { prefix: ['313'], city: 'Udaipur', state: 'Rajasthan' },
  { prefix: ['324'], city: 'Kota', state: 'Rajasthan' },
  { prefix: ['334'], city: 'Bikaner', state: 'Rajasthan' },
  { prefix: ['342'], city: 'Jodhpur', state: 'Rajasthan' },

  // --- Uttar Pradesh & Uttarakhand (201xxx - 285xxx) ---
  { prefix: ['201'], city: 'Noida / Ghaziabad', state: 'Uttar Pradesh' },
  { prefix: ['202'], city: 'Aligarh', state: 'Uttar Pradesh' },
  { prefix: ['208', '209'], city: 'Kanpur', state: 'Uttar Pradesh' },
  { prefix: ['221'], city: 'Varanasi', state: 'Uttar Pradesh' },
  { prefix: ['226', '227'], city: 'Lucknow', state: 'Uttar Pradesh' },
  { prefix: ['231'], city: 'Mirzapur', state: 'Uttar Pradesh' },
  { prefix: ['243'], city: 'Bareilly', state: 'Uttar Pradesh' },
  { prefix: ['244'], city: 'Moradabad', state: 'Uttar Pradesh' },
  { prefix: ['247'], city: 'Saharanpur', state: 'Uttar Pradesh' },
  { prefix: ['248', '249'], city: 'Dehradun', state: 'Uttarakhand' },
  { prefix: ['250'], city: 'Meerut', state: 'Uttar Pradesh' },
  { prefix: ['263'], city: 'Nainital', state: 'Uttarakhand' },
  { prefix: ['273'], city: 'Gorakhpur', state: 'Uttar Pradesh' },
  { prefix: ['281'], city: 'Mathura', state: 'Uttar Pradesh' },
  { prefix: ['282'], city: 'Agra', state: 'Uttar Pradesh' },

  // --- West Bengal (700xxx - 743xxx) ---
  { prefix: ['700'], city: 'Kolkata', state: 'West Bengal' },
  { prefix: ['711', '712'], city: 'Howrah', state: 'West Bengal' },
  { prefix: ['713'], city: 'Durgapur / Asansol', state: 'West Bengal' },
  { prefix: ['734'], city: 'Siliguri / Darjeeling', state: 'West Bengal' },

  // --- Madhya Pradesh & Chhattisgarh (450xxx - 495xxx) ---
  { prefix: ['452'], city: 'Indore', state: 'Madhya Pradesh' },
  { prefix: ['456'], city: 'Ujjain', state: 'Madhya Pradesh' },
  { prefix: ['462'], city: 'Bhopal', state: 'Madhya Pradesh' },
  { prefix: ['474'], city: 'Gwalior', state: 'Madhya Pradesh' },
  { prefix: ['482'], city: 'Jabalpur', state: 'Madhya Pradesh' },
  { prefix: ['490', '491'], city: 'Bhilai / Durg', state: 'Chhattisgarh' },
  { prefix: ['492'], city: 'Raipur', state: 'Chhattisgarh' },
  { prefix: ['495'], city: 'Bilaspur', state: 'Chhattisgarh' },

  // --- Haryana, Punjab & Chandigarh (121xxx - 160xxx) ---
  { prefix: ['121'], city: 'Faridabad', state: 'Haryana' },
  { prefix: ['122'], city: 'Gurugram', state: 'Haryana' },
  { prefix: ['124'], city: 'Rohtak', state: 'Haryana' },
  { prefix: ['125'], city: 'Hisar', state: 'Haryana' },
  { prefix: ['131'], city: 'Sonipat', state: 'Haryana' },
  { prefix: ['132'], city: 'Panipat / Karnal', state: 'Haryana' },
  { prefix: ['133', '134'], city: 'Ambala / Panchkula', state: 'Haryana' },
  { prefix: ['141'], city: 'Ludhiana', state: 'Punjab' },
  { prefix: ['143'], city: 'Amritsar', state: 'Punjab' },
  { prefix: ['144'], city: 'Jalandhar', state: 'Punjab' },
  { prefix: ['147'], city: 'Patiala', state: 'Punjab' },
  { prefix: ['151'], city: 'Bathinda', state: 'Punjab' },
  { prefix: ['160'], city: 'Chandigarh', state: 'Chandigarh' },

  // --- Odisha (751xxx - 770xxx) ---
  { prefix: ['751'], city: 'Bhubaneswar', state: 'Odisha' },
  { prefix: ['753'], city: 'Cuttack', state: 'Odisha' },
  { prefix: ['752'], city: 'Puri', state: 'Odisha' },
  { prefix: ['760'], city: 'Berhampur', state: 'Odisha' },
  { prefix: ['769'], city: 'Rourkela', state: 'Odisha' },

  // --- Bihar & Jharkhand (800xxx - 835xxx) ---
  { prefix: ['800'], city: 'Patna', state: 'Bihar' },
  { prefix: ['801'], city: 'Danapur', state: 'Bihar' },
  { prefix: ['823'], city: 'Gaya', state: 'Bihar' },
  { prefix: ['826'], city: 'Dhanbad', state: 'Jharkhand' },
  { prefix: ['831'], city: 'Jamshedpur', state: 'Jharkhand' },
  { prefix: ['834'], city: 'Ranchi', state: 'Jharkhand' },
  { prefix: ['842'], city: 'Muzaffarpur', state: 'Bihar' },

  // --- Assam & Northeast (781xxx - 799xxx) ---
  { prefix: ['781'], city: 'Guwahati', state: 'Assam' },
  { prefix: ['786'], city: 'Dibrugarh', state: 'Assam' },
  { prefix: ['793'], city: 'Shillong', state: 'Meghalaya' },
  { prefix: ['795'], city: 'Imphal', state: 'Manipur' },
  { prefix: ['797'], city: 'Kohima / Dimapur', state: 'Nagaland' },
  { prefix: ['799'], city: 'Agartala', state: 'Tripura' },

  // --- Jammu & Kashmir / Ladakh / HP (171xxx - 194xxx) ---
  { prefix: ['171'], city: 'Shimla', state: 'Himachal Pradesh' },
  { prefix: ['176'], city: 'Dharamshala', state: 'Himachal Pradesh' },
  { prefix: ['180'], city: 'Jammu', state: 'Jammu and Kashmir' },
  { prefix: ['190'], city: 'Srinagar', state: 'Jammu and Kashmir' },
  { prefix: ['194'], city: 'Leh', state: 'Ladakh' },
];

// Fallback broad state by first 2 digits
const STATE_BY_2DIGIT: Record<string, string> = {
  '11': 'Delhi',
  '12': 'Haryana',
  '13': 'Haryana',
  '14': 'Punjab',
  '15': 'Punjab',
  '16': 'Chandigarh',
  '17': 'Himachal Pradesh',
  '18': 'Jammu and Kashmir',
  '19': 'Jammu and Kashmir',
  '20': 'Uttar Pradesh',
  '21': 'Uttar Pradesh',
  '22': 'Uttar Pradesh',
  '23': 'Uttar Pradesh',
  '24': 'Uttar Pradesh',
  '25': 'Uttar Pradesh',
  '26': 'Uttarakhand',
  '27': 'Uttar Pradesh',
  '28': 'Uttar Pradesh',
  '30': 'Rajasthan',
  '31': 'Rajasthan',
  '32': 'Rajasthan',
  '33': 'Rajasthan',
  '34': 'Rajasthan',
  '36': 'Gujarat',
  '37': 'Gujarat',
  '38': 'Gujarat',
  '39': 'Gujarat',
  '40': 'Maharashtra',
  '41': 'Maharashtra',
  '42': 'Maharashtra',
  '43': 'Maharashtra',
  '44': 'Maharashtra',
  '45': 'Madhya Pradesh',
  '46': 'Madhya Pradesh',
  '47': 'Madhya Pradesh',
  '48': 'Madhya Pradesh',
  '49': 'Chhattisgarh',
  '50': 'Telangana',
  '51': 'Andhra Pradesh',
  '52': 'Andhra Pradesh',
  '53': 'Andhra Pradesh',
  '56': 'Karnataka',
  '57': 'Karnataka',
  '58': 'Karnataka',
  '59': 'Karnataka',
  '60': 'Tamil Nadu',
  '61': 'Tamil Nadu',
  '62': 'Tamil Nadu',
  '63': 'Tamil Nadu',
  '64': 'Tamil Nadu',
  '67': 'Kerala',
  '68': 'Kerala',
  '69': 'Kerala',
  '70': 'West Bengal',
  '71': 'West Bengal',
  '72': 'West Bengal',
  '73': 'West Bengal',
  '74': 'West Bengal',
  '75': 'Odisha',
  '76': 'Odisha',
  '77': 'Odisha',
  '78': 'Assam',
  '79': 'North Eastern Region',
  '80': 'Bihar',
  '81': 'Bihar',
  '82': 'Jharkhand',
  '83': 'Jharkhand',
  '84': 'Bihar',
  '85': 'Bihar',
};

// In-memory cache for fast lookups
const pincodeCache = new Map<string, PincodeInfo>();

/**
 * Synchronous local pincode resolution from built-in prefix directory
 */
export function lookupPincodeSync(pincode: string): PincodeInfo | null {
  const clean = pincode.replace(/[^0-9]/g, '').trim();
  if (clean.length < 3) return null;

  if (pincodeCache.has(clean)) {
    return pincodeCache.get(clean)!;
  }

  // 1. Try 3-digit prefix exact match
  const prefix3 = clean.slice(0, 3);
  for (const item of PIN_DIRECTORY) {
    const prefixes = Array.isArray(item.prefix) ? item.prefix : [item.prefix];
    if (prefixes.includes(prefix3)) {
      const info: PincodeInfo = {
        city: item.city,
        state: item.state,
        source: 'local',
      };
      if (clean.length === 6) pincodeCache.set(clean, info);
      return info;
    }
  }

  // 2. Try 2-digit state fallback
  const prefix2 = clean.slice(0, 2);
  if (STATE_BY_2DIGIT[prefix2]) {
    const info: PincodeInfo = {
      city: '',
      state: STATE_BY_2DIGIT[prefix2],
      source: 'local',
    };
    return info;
  }

  return null;
}

/**
 * Asynchronous lookup: checks local fast table first,
 * and if 6 digits provided, also queries India Post API with quick timeout for hyper-local post office district/city name.
 */
export async function lookupPincode(pincode: string): Promise<PincodeInfo | null> {
  const clean = pincode.replace(/[^0-9]/g, '').trim();
  if (clean.length !== 6) {
    return lookupPincodeSync(clean);
  }

  // Check cache
  if (pincodeCache.has(clean)) {
    return pincodeCache.get(clean)!;
  }

  // Local fallback base
  const localMatch = lookupPincodeSync(clean);

  try {
    // Attempt postal API with 1.2s timeout so UI is never blocked
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1200);

    const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`, {
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data[0]?.Status === 'Success' && data[0]?.PostOffice?.length > 0) {
        const po = data[0].PostOffice[0];
        const city = po.District || po.Block || po.Circle || localMatch?.city || '';
        const state = po.State || localMatch?.state || '';
        const result: PincodeInfo = {
          city,
          state,
          district: po.District,
          source: 'api',
        };
        pincodeCache.set(clean, result);
        return result;
      }
    }
  } catch (_e) {
    // Network offline / timed out: safely use local match
  }

  if (localMatch) {
    pincodeCache.set(clean, localMatch);
    return localMatch;
  }

  return null;
}
