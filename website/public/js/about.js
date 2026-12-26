import { contactBox } from './contact.js';
import { $, h } from './dom.js';
import { getLang, t } from './i18n.js';

const COPY = {
  en: {
    lead: 'Everything here was collected from public pages in December 2026. Nearly every entry links to the page it came from.',
    parts: [
      ['Call before you travel', ['Officers are transferred often and offices move. A name or number here is what the source page showed when it was collected.', 'Some old local numbers no longer work. Numbers a phone cannot dial as written are shown as plain text.']],
      ['Where the data comes from', ['Villages and people: Bangladesh Bureau of Statistics, Population and Housing Census 2022.', 'Officers and offices: the websites of districts, upazilas, ministries and city corporations.', 'Hospitals and clinics: the health directorate’s facility registry. Schools: the ministry registers. NGOs: the social services department, NGO Affairs Bureau and Microcredit Regulatory Authority. Banks: the banks’ own branch pages.', 'Shops, transport, places of worship and rivers: OpenStreetMap, where coverage is uneven. A missing shop does not mean there is none.']],
      ['What is approximate', ['Union outlines are the 2020 edition. Newer unions and most renumbered Dhaka wards have no published outline.', 'About half of the villages have a dot. Positions come from GeoNames and OpenStreetMap, and from jummania/Bangladesh-Geo (CC BY 4.0), each taken only where a village of the same name is in the same union. Villages without a dot have no reliable position. No village outlines exist, so none are drawn.', 'Many villages had no published Bangla name. Those spellings were written by machine, and the page says so in Bangla.', 'Where a source gave only an address, the place was read from the address. Each entry says how it was placed.']],
      ['What is left out', ['Officers’ personal numbers and photos, and military personnel and sites.', 'Mobile numbers of shops and NGOs, and map entries that were only a person’s name or home. If you still find a private person here, please report it.', 'Census figures for villages of five households or fewer, and counts by sex that could point to one person.']],
      ['Using the data', ['© OpenStreetMap contributors, under the ODbL: credit them and share adapted databases alike. GeoNames, CC BY 4.0. Boundaries: BBS through OCHA and geoBoundaries, CC BY 3.0 IGO.', 'No open licence was found for the government and bank pages. Check with the source before you republish in bulk.']],
    ],
  },
  bn: {
    lead: 'সব তথ্য ২০২৬ সালের ডিসেম্বরে উন্মুক্ত ওয়েবসাইট থেকে নেওয়া। প্রায় সব তথ্যের সঙ্গে সূত্রের লিংক আছে।',
    parts: [
      ['যাওয়ার আগে ফোন করুন', ['কর্মকর্তারা প্রায়ই বদলি হন, অফিসও সরে যায়। সংগ্রহের দিন সূত্রের পাতায় যে নাম ও নম্বর ছিল, এখানে তা-ই আছে।', 'পুরোনো কিছু নম্বর এখন আর চালু নেই। যে নম্বরে সরাসরি ফোন করা যায় না, সেটি শুধু লেখা হিসেবে দেখানো হয়।']],
      ['তথ্য এসেছে যেখান থেকে', ['গ্রাম ও জনসংখ্যা: বাংলাদেশ পরিসংখ্যান ব্যুরোর জনশুমারি ও গৃহগণনা ২০২২।', 'কর্মকর্তা ও অফিস: জেলা, উপজেলা, মন্ত্রণালয় ও সিটি করপোরেশনের ওয়েবসাইট।', 'হাসপাতাল ও ক্লিনিক: স্বাস্থ্য অধিদপ্তরের তালিকা। স্কুল ও কলেজ: মন্ত্রণালয়ের তালিকা। এনজিও: সমাজসেবা অধিদপ্তর, এনজিওবিষয়ক ব্যুরো ও মাইক্রোক্রেডিট রেগুলেটরি অথরিটি। ব্যাংক: ব্যাংকগুলোর নিজস্ব ওয়েবসাইট।', 'দোকান, পরিবহন, উপাসনালয় ও নদী: ওপেনস্ট্রিটম্যাপ। সব এলাকায় এর তথ্য সমান নয়। কোনো দোকান তালিকায় না থাকলেও বাস্তবে থাকতে পারে।']],
      ['যেখানে ভুল থাকতে পারে', ['ইউনিয়নের সীমানা ২০২০ সালের। নতুন ইউনিয়ন ও ঢাকার নতুন নম্বরের বেশির ভাগ ওয়ার্ডের সীমানা কোথাও প্রকাশিত হয়নি।', 'প্রায় অর্ধেক গ্রামে বিন্দু আছে। অবস্থান এসেছে জিওনেমস, ওপেনস্ট্রিটম্যাপ ও jummania/Bangladesh-Geo (CC BY 4.0) থেকে, শুধু সেই গ্রামে যার একই নামের গ্রাম একই ইউনিয়নে পাওয়া গেছে। যেসব গ্রামে বিন্দু নেই, তাদের নির্ভরযোগ্য অবস্থান জানা যায়নি। গ্রামের সীমানা নেই, তাই আঁকা হয়নি।', 'অনেক গ্রামের বাংলা নাম কোথাও পাওয়া যায়নি। সেসব বানান যন্ত্রে লেখা, গ্রামের পাতায় তা বলা আছে।', 'সূত্রে শুধু ঠিকানা থাকলে ঠিকানা পড়ে এলাকা ঠিক করা হয়েছে। কোন তথ্যের এলাকা কীভাবে ঠিক হয়েছে, তা সঙ্গে লেখা আছে।']],
      ['যা রাখা হয়নি', ['কর্মকর্তাদের ব্যক্তিগত নম্বর ও ছবি, সেনাসদস্য ও সামরিক স্থাপনার তথ্য।', 'দোকান ও এনজিওর মোবাইল নম্বর। মানচিত্রের যেসব তথ্যে শুধু কারও নাম বা বাড়ির কথা ছিল, সেগুলোও বাদ। এরপরও কোনো সাধারণ মানুষের তথ্য চোখে পড়লে জানান।', 'পাঁচ বা তার কম পরিবারের গ্রামের জনশুমারির হিসাব। নারী-পুরুষের যে হিসাব থেকে একজন মানুষকে চেনা যেতে পারে, তা-ও রাখা হয়নি।']],
      ['তথ্য ব্যবহারের শর্ত', ['© OpenStreetMap contributors, ODbL লাইসেন্স: নাম উল্লেখ করতে হবে, বদলানো ডেটাবেজ একই শর্তে দিতে হবে। GeoNames: CC BY 4.0। সীমানা: বিবিএস, ওসিএইচএ ও জিওবাউন্ডারিজের মাধ্যমে, CC BY 3.0 IGO।', 'সরকারি ও ব্যাংকের পাতায় কোনো উন্মুক্ত লাইসেন্স পাওয়া যায়নি। বড় আকারে প্রকাশের আগে সূত্রের সঙ্গে কথা বলে নিন।']],
    ],
  },
};

export function render() {
  document.title = `${t('about')} | ${t('brand')}`;
  const c = COPY[getLang()];
  $('view-about').replaceChildren(h('div.inner.prose', h('h1', t('about')), h('p.intro', c.lead), h('section.public', h('h2', t('publicTitle')), h('p', t('publicText'))), c.parts.map(([title, lines]) => h('section', h('h2', title), lines.map((l) => h('p', l)))), contactBox()));
}
