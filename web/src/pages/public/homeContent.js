// Owner: Yasasmi. Everything the home page says about PCI Colombo, taken from the company's
// Business Profile (the PDF in our project). Change the words here, not in HomePage.jsx.

export const COMPANY = {
  name: "Pest Control In Colombo (Pvt) Ltd",
  shortName: "PCI Colombo",
  address: "No 295, Main Road, Attidiya, Dehiwala",
  hotline: "0763138402",
  hotlineDisplay: "076 313 8402",
  hotlineLink: "tel:+94763138402",
  email: "pciprivateltd@gmail.com",
  website: "www.pcicolombo.lk",
  websiteLink: "https://www.pcicolombo.lk",
  mapLink: "https://www.openstreetmap.org/search?query=295%20Main%20Road%20Attidiya%20Dehiwala",
  vision:
    "To be the premier provider of integrated pest control and facility management solutions in Colombo.",
  mission:
    "Delivering eco-friendly, professional, and reliable services to ensure healthy and safe environments for all our clients.",
};

// The four core services, plus the other services in the profile
export const SERVICES = [
  {
    name: "Pest control",
    text: "Inspection and treatment for rats, cockroaches, termites, mosquitoes and bed bugs, at homes and businesses.",
  },
  {
    name: "Fumigation",
    text: "For severe infestations, such as drywood termites, and for warehouses and stores.",
  },
  {
    name: "Disinfection",
    text: "Disinfection of homes, offices and work areas, so the people inside stay healthy.",
  },
  {
    name: "Facility maintenance",
    text: "Building maintenance and facility care, so problems are fixed before pests move in.",
  },
];

export const MORE_SERVICES = ["Corporate training and development", "Specialised consultancy and compliance"];

// "Which pest is it?": the three steps from each guideline page of the profile, shortened
export const PESTS = [
  {
    id: "rats",
    name: "Rats",
    steps: [
      { title: "Find and seal the way in", points: ["Rats get through holes the size of a thumb (about 12 mm).", "Check pipe routes, doors, vents and roof areas.", "Pack holes with steel wool, then seal them with cement or metal sheets."] },
      { title: "Remove them", points: ["Traps are best for homes: snap, electronic or glue traps.", "Place traps along walls, where rats like to run.", "Poison baits are for large infestations and handled by professionals."] },
      { title: "Take away food, water and shelter", points: ["Keep food in heavy plastic or sealed containers.", "Fix leaking pipes and keep buckets covered.", "Clear clutter and trim branches that touch the walls."] },
    ],
    safety: "With children or pets at home, use tamper-resistant bait stations or physical traps only.",
  },
  {
    id: "cockroaches",
    name: "Cockroaches",
    steps: [
      { title: "Find and seal the way in", points: ["Cockroaches get through gaps as small as 1.6 mm.", "Check under sinks, behind appliances and inside wall voids.", "Seal cracks with silicone caulk and fix plumbing leaks."] },
      { title: "Remove them", points: ["Baits (gels and stations) work very well.", "Contact insecticides treat visible roaches and entry points.", "Growth regulators stop them from breeding."] },
      { title: "Take away food, water and shelter", points: ["Store food in airtight containers and clean up crumbs.", "Repair leaks and keep sinks dry.", "Remove cardboard, paper and old bags where they hide."] },
    ],
    safety: "Keep insecticides and baits out of reach of children and pets.",
  },
  {
    id: "termites",
    name: "Termites",
    steps: [
      { title: "Find and seal the way in", points: ["Termites enter through tiny cracks in foundations and along pipes.", "Inspect foundations, walls and ground-level entry points.", "Seal cracks and stop wood from touching the soil."] },
      { title: "Remove the colony", points: ["Monitoring and bait stations find and remove colonies.", "Liquid termiticides around the building make a barrier.", "Severe drywood infestations may need fumigation."] },
      { title: "Take away food and moisture", points: ["Remove wood, mulch and debris touching the soil.", "Repair leaking roofs and pipes.", "Keep crawlspaces ventilated and dry."] },
    ],
    safety: "A professional inspection is the most important step in removing a colony.",
  },
  {
    id: "mosquitoes",
    name: "Mosquitoes",
    steps: [
      { title: "Remove breeding places", points: ["Mosquitoes breed in standing water.", "Empty and scrub containers that hold water every week.", "Fit mesh screens on windows, doors and vents."] },
      { title: "Control adult mosquitoes", points: ["Professional fogging (ULV) reduces large populations.", "Barrier treatments on plants and shaded areas.", "Targeted sprays where mosquitoes rest and breed."] },
      { title: "Protect yourself", points: ["Use registered repellents on exposed skin.", "Wear long sleeves and long trousers.", "Keep grass and shrubs trimmed."] },
    ],
    safety: "Limit outdoor activity at dusk and dawn, when mosquitoes are most active.",
  },
  {
    id: "bedbugs",
    name: "Bed bugs",
    steps: [
      { title: "Inspect and prepare", points: ["Check mattress seams, bed frames and furniture.", "Remove clutter and seal infested items in bags.", "Caulk cracks in walls and baseboards."] },
      { title: "Treat", points: ["Steam or dry heat on mattresses and furniture.", "Insecticide treatment of cracks and crevices.", "Encasements on mattresses and box springs."] },
      { title: "After treatment", points: ["Use interceptors under bed legs to keep checking.", "Wash and dry bedding on high heat.", "Inspect luggage and rooms when travelling."] },
    ],
    safety: "Heat treatment by professionals is recommended for heavy infestations.",
  },
];

// How it works in our system (a real sequence, so the steps are numbered)
export const HOW_IT_WORKS = [
  { title: "Create your account", text: "Sign up with your email, in a minute." },
  { title: "Send a request", text: "Tell us the location, the pest and who is at the premises. Add photos if you like." },
  { title: "We inspect", text: "Our team visits at a time that suits you and records what they find." },
  { title: "Read and agree", text: "You see the chemicals, side effects and precautions. Nothing is used until you agree." },
  { title: "Treatment", text: "Our employee follows a safety checklist and you can follow every step online." },
];

// "Our Proud Customers" page of the profile, exactly as written there
export const CUSTOMERS = [
  "Highland - Milco (Pvt) Ltd",
  "HDFC Bank",
  "Ceylon Theatres (Pvt) Ltd",
  "Regal Cinemas",
  "BOC Property Development - Merchant Tower",
  "SLBC - Radio Ceylon",
  "German-Sri Lanka Friendship Hospital for Women",
  "National Transport Commission",
  "Presidential Secretariat",
  "Majmaul Khairath Masjid - Mosque",
  "Provincial Education Department - Western Province",
];
