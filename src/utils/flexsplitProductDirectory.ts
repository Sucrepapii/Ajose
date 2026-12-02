import { FlexSplitCategory } from "@/utils/flexsplitShared";

export interface DirectoryProduct {
  id: string;
  title: string;
  subtitle: string;
  category: FlexSplitCategory;
  estimatedPriceNaira: number;
  storeHint: string;
  suggestedWeeks: number;
  popular?: boolean;
}

/**
 * Built-in browsable Nigerian product directory for Àjọṣe FlexSplit Custom Product Goals.
 * Shoppers can browse & pick any real product (phones, laptops, appliances, solar,
 * Ebeano grocery vouchers, events, services), customize the target price to match their
 * preferred seller, and save small-small — with 100% funded funds disbursing straight
 * to their own verified bank account so they can buy from any store.
 */
export const FLEXSPLIT_PRODUCT_DIRECTORY: DirectoryProduct[] = [
  // PHONES, LAPTOPS & GADGETS
  {
    id: "dir-iphone-16-pro",
    title: "iPhone 16 Pro (256GB — Factory Unlocked)",
    subtitle: "A18 Pro • Titanium • Save weekly or monthly, buy from any trusted store",
    category: "gadgets",
    estimatedPriceNaira: 1650000,
    storeHint: "Any Apple Reseller / Slot / Computer Village",
    suggestedWeeks: 12,
    popular: true,
  },
  {
    id: "dir-iphone-15-128",
    title: "iPhone 15 (128GB — Brand New / UK Used)",
    subtitle: "Dynamic Island • USB-C • Adjustable target price to match your dealer",
    category: "gadgets",
    estimatedPriceNaira: 980000,
    storeHint: "Any Phone Store / Certified Reseller",
    suggestedWeeks: 10,
    popular: true,
  },
  {
    id: "dir-samsung-s25-ultra",
    title: "Samsung Galaxy S25 Ultra (256GB)",
    subtitle: "S-Pen • 200MP Camera • 0% interest personal savings target",
    category: "gadgets",
    estimatedPriceNaira: 1720000,
    storeHint: "Samsung Experience Store / Any Gadget Dealer",
    suggestedWeeks: 12,
    popular: true,
  },
  {
    id: "dir-redmi-note-14-pro",
    title: "Xiaomi Redmi Note 14 Pro (256GB)",
    subtitle: "AMOLED Display • 5110mAh Battery • Budget-friendly weekly plan",
    category: "gadgets",
    estimatedPriceNaira: 395000,
    storeHint: "Any Phone Store / Jumia / Slot",
    suggestedWeeks: 8,
  },
  {
    id: "dir-macbook-air-m3",
    title: "Apple MacBook Air M3 (13-inch, 16GB/512GB)",
    subtitle: "Ideal for founders, developers & creators • Save solo or split with team",
    category: "gadgets",
    estimatedPriceNaira: 1850000,
    storeHint: "Any Laptop Store / Certified Apple Dealer",
    suggestedWeeks: 12,
    popular: true,
  },
  {
    id: "dir-hp-elitebook-840",
    title: "HP EliteBook 840 G8 (Core i7, 16GB/512GB)",
    subtitle: "Work & study powerhouse • Save weekly without touching emergency cash",
    category: "gadgets",
    estimatedPriceNaira: 540000,
    storeHint: "Any Laptop Dealer / Computer Village",
    suggestedWeeks: 8,
  },
  {
    id: "dir-ps5-slim",
    title: "Sony PlayStation 5 Slim (1TB Disc Edition)",
    subtitle: "4K Gaming • DualSense Controller • Solo or squad birthday split",
    category: "gadgets",
    estimatedPriceNaira: 790000,
    storeHint: "Any Gaming Store / Mall Electronics",
    suggestedWeeks: 10,
  },

  // HOME APPLIANCES & SOLAR POWER
  {
    id: "dir-solar-35kva",
    title: "3.5kVA Hybrid Solar Inverter + Lithium Battery Bundle",
    subtitle: "24/7 uninterrupted home/office power • Save toward installation",
    category: "household",
    estimatedPriceNaira: 1450000,
    storeHint: "Any Solar Installer / Power Showroom",
    suggestedWeeks: 12,
    popular: true,
  },
  {
    id: "dir-solar-15kva",
    title: "1.5kVA Portable Power Station / Mini Inverter Kit",
    subtitle: "Powers laptops, WiFi, TV & fans • Ideal for remote workers",
    category: "household",
    estimatedPriceNaira: 480000,
    storeHint: "Any Solar / Electronics Dealer",
    suggestedWeeks: 8,
  },
  {
    id: "dir-thermocool-fridge",
    title: "Haier Thermocool Double-Door Refrigerator (280L)",
    subtitle: "Frost-free • Energy saving • Pay small-small with zero loan interest",
    category: "household",
    estimatedPriceNaira: 495000,
    storeHint: "Haier Thermocool / Fouani / Any Appliance Store",
    suggestedWeeks: 8,
    popular: true,
  },
  {
    id: "dir-hisense-tv-55",
    title: "Hisense 55\" 4K UHD Smart TV",
    subtitle: "Netflix / YouTube built-in • Solo installments or housewarming split",
    category: "household",
    estimatedPriceNaira: 560000,
    storeHint: "Fouani / Alaba / Any Electronics Store",
    suggestedWeeks: 8,
  },
  {
    id: "dir-bruhm-ac-15hp",
    title: "Bruhm 1.5HP Low-Voltage Inverter Split AC",
    subtitle: "Runs on small generator & solar • Low energy consumption",
    category: "household",
    estimatedPriceNaira: 440000,
    storeHint: "Any Appliance Showroom",
    suggestedWeeks: 8,
  },
  {
    id: "dir-lg-washing-machine",
    title: "LG 8kg Front-Load Inverter Washing Machine",
    subtitle: "Direct Drive motor • Quiet wash • Save weekly, buy cash",
    category: "household",
    estimatedPriceNaira: 585000,
    storeHint: "Fouani / LG Showroom",
    suggestedWeeks: 10,
  },

  // SUPERMARKETS & GROCERIES (EBEANO ETC.)
  {
    id: "dir-ebeano-200k",
    title: "₦200,000 Monthly Supermarket Grocery Haul (Ebeano / Shoprite)",
    subtitle: "Save ₦50k/week all month — cash out to your bank on shopping day",
    category: "groceries",
    estimatedPriceNaira: 200000,
    storeHint: "Prince Ebeano / Shoprite / Blenco / Market",
    suggestedWeeks: 4,
    popular: true,
  },
  {
    id: "dir-family-food-500k",
    title: "Mega Family Bulk Foodstuff & Festive Hamper",
    subtitle: "Rice, cooking oil, provisions & drinks • Solo or split with siblings",
    category: "groceries",
    estimatedPriceNaira: 500000,
    storeHint: "Ebeano / Mile 12 / Wholesale Food Market",
    suggestedWeeks: 8,
    popular: true,
  },
  {
    id: "dir-monthly-provisions-100k",
    title: "₦100,000 Bi-Weekly / Monthly Provisions Basket",
    subtitle: "Build your household food budget stress-free every week",
    category: "groceries",
    estimatedPriceNaira: 100000,
    storeHint: "Any Supermarket or Neighborhood Mart",
    suggestedWeeks: 4,
  },

  // EVENTS & VIP TABLES
  {
    id: "dir-detty-dec-table",
    title: "Detty December Concert / Club VIP Table Split",
    subtitle: "Split equally with your squad — auto-refunds minus gateway fee if deadline misses",
    category: "events",
    estimatedPriceNaira: 1500000,
    storeHint: "Any Event Promoter / Concert Venue",
    suggestedWeeks: 6,
  },
  {
    id: "dir-weekend-resort-getaway",
    title: "Beach House / Resort Group Getaway Package",
    subtitle: "Split accommodation, boat cruise & dining with friends transparently",
    category: "events",
    estimatedPriceNaira: 850000,
    storeHint: "Landmark / Tarkwa Bay / Ilashe Resorts",
    suggestedWeeks: 6,
  },

  // SERVICES & BIG BILLS
  {
    id: "dir-annual-rent",
    title: "Annual House Rent Target Plan",
    subtitle: "Build your rent peacefully every month — disburses directly to your bank",
    category: "services",
    estimatedPriceNaira: 2500000,
    storeHint: "Disburses to Your Verified Bank Account",
    suggestedWeeks: 24,
  },
  {
    id: "dir-school-fees",
    title: "Termly Tuition & School Fees Plan",
    subtitle: "Spread school fees weekly before resumption — zero education loan interest",
    category: "services",
    estimatedPriceNaira: 650000,
    storeHint: "Disburses to Your Verified Bank Account",
    suggestedWeeks: 10,
  },
  {
    id: "dir-flight-ticket",
    title: "International / Local Flight Ticket Fund",
    subtitle: "Lock your travel budget ahead of peak holiday fares",
    category: "services",
    estimatedPriceNaira: 1200000,
    storeHint: "Any Airline / Travel Agency",
    suggestedWeeks: 10,
  },
];
