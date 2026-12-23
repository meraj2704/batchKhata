import type { Lang } from '@batchkhata/shared/client';
import { SiteFooter, SiteHeader } from './landing';

type Doc = { title: string; parts: [string, string[]][] };
/** Plain-language drafts that match what the software does. A lawyer should read them before the public launch. */
const DOCS: Record<'privacy' | 'terms', Record<Lang, Doc>> = {
  privacy: {
    bn: { title: 'গোপনীয়তা নীতি', parts: [
      ['কী তথ্য রাখি', ['মালিক ও স্টাফের নাম, ফোন, ইমেইল।', 'শিক্ষার্থীর নাম, শ্রেণি, স্কুল, অভিভাবকের নাম ও ফোন, হাজিরা, নম্বর ও ফি।', 'জন্মনিবন্ধন বা জাতীয় পরিচয়পত্রের নম্বর আমরা চাই না।']],
      ['কেন রাখি', ['শুধু সেন্টারের হিসাব রাখা এবং অভিভাবককে এসএমএস পাঠানোর জন্য। বিজ্ঞাপনের জন্য ব্যবহার করি না, বিক্রি করি না।']],
      ['কে দেখতে পারেন', ['সেন্টারের মালিক ও তাঁর আমন্ত্রিত মানুষ। শিক্ষকেরা শুধু নিজের ব্যাচ দেখেন, টাকার হিসাব ও অভিভাবকের ফোন দেখেন না।', 'এসএমএস পাঠাতে নম্বর ও লেখা এসএমএস কোম্পানির কাছে যায়।', 'আমাদের কর্মী সাহায্য বা সমস্যা সমাধানের প্রয়োজনে দেখতে পারেন।']],
      ['অভিভাবকের সম্মতি', ['তথ্য রাখা ও এসএমএস পাঠানোর জন্য অভিভাবকের সম্মতি নেওয়া সেন্টারের দায়িত্ব। কেউ না চাইলে তাঁর এসএমএস বন্ধ করা যায়।']],
      ['কতদিন রাখি', ['সেন্টার যেকোনো শিক্ষার্থীর ব্যক্তিগত তথ্য মুছতে পারে। তখন টাকার হিসাবে শুধু শিক্ষার্থী নম্বর থাকে।', 'মেয়াদ শেষ হওয়ার ৯০ দিন পর সেন্টারের তথ্য মুছে ফেলা হতে পারে। ব্যাকআপে আরও কিছুদিন থাকতে পারে।']],
      ['ফোনে যা থাকে', ['লগইন রাখতে একটি কুকি এবং ইন্টারনেট ছাড়া হাজিরা নিতে আপনার ব্যাচের তালিকা ফোনে থাকে। লগআউট করলে মুছে যায়।']]] },
    en: { title: 'Privacy policy', parts: [
      ['What we keep', ['Name, phone and email of the owner and staff.', 'Student name, class, school, guardian name and phone, attendance, marks and fees.', 'We do not ask for birth certificate or national ID numbers.']],
      ['Why', ['Only to run the centre’s records and to send SMS to guardians. We do not use it for advertising and do not sell it.']],
      ['Who can see it', ['The centre owner and the people they invite. Teachers see only their own batches, without money or guardian phone numbers.', 'To send an SMS, the number and text go to the SMS company.', 'Our staff may look when needed for support or to fix a problem.']],
      ['Guardian agreement', ['The centre must have the guardian’s agreement to store data and send SMS. SMS can be turned off for any guardian.']],
      ['How long', ['A centre can delete any student’s personal data. Money records then keep only the student number.', 'A centre’s data may be deleted 90 days after its access ends. Backups may keep it a little longer.']],
      ['On your phone', ['One cookie keeps you logged in, and your batch lists are kept so attendance works without internet. Logging out removes them.']]] },
  },
  terms: {
    bn: { title: 'শর্তাবলি', parts: [
      ['সেবা', ['BatchKhata কোচিং সেন্টারের ফি, হাজিরা, ফলাফল ও এসএমএসের সফটওয়্যার। এটি SoftOnli Tech-এর সেবা।']],
      ['ট্রায়াল ও টাকা', ['প্রথম ৩০ দিন ফ্রি। এরপর শিক্ষার্থীর সংখ্যা অনুযায়ী মাসিক বা বার্ষিক টাকা। এসএমএসের খরচ আলাদা।', 'টাকা না দিলে মেয়াদের ৫ দিন পর শুধু দেখা ও ডাউনলোড করা যায়।']],
      ['আপনার দায়িত্ব', ['সঠিক তথ্য দেওয়া, পাসওয়ার্ড গোপন রাখা এবং অভিভাবকের সম্মতি নেওয়া।', 'এসএমএস শুধু কোচিংয়ের কাজে ব্যবহার করা। প্রতারণা, হয়রানি বা বিজ্ঞাপনের জন্য নয়।']],
      ['আমাদের দায়িত্ব', ['তথ্য নিরাপদ রাখা, প্রতিদিন ব্যাকআপ রাখা এবং সমস্যা হলে দ্রুত ঠিক করা।', 'মোবাইল কোম্পানির সমস্যায় এসএমএস দেরি হতে পারে। না পৌঁছানো এসএমএসের টাকা ব্যালেন্সে ফেরত যায়।']],
      ['আপনার তথ্য আপনার', ['যেকোনো সময় এক্সেলে সব তথ্য নামাতে পারবেন।']],
      ['বন্ধ করা', ['আপনি যেকোনো সময় ছেড়ে দিতে পারেন। নিয়ম ভাঙলে কারণ জানিয়ে আমরা সেন্টার বন্ধ রাখতে পারি।']]] },
    en: { title: 'Terms', parts: [
      ['The service', ['BatchKhata is software for coaching centre fees, attendance, results and SMS, run by SoftOnli Tech.']],
      ['Trial and payment', ['The first 30 days are free. After that you pay monthly or yearly by number of students. SMS is charged separately.', 'If you do not pay, 5 days after your plan ends you can only view and export.']],
      ['Your part', ['Enter correct information, keep your password private, and have the guardians’ agreement.', 'Use SMS only for your centre’s work, never for fraud, harassment or advertising.']],
      ['Our part', ['Keep data safe, back it up every day, and fix problems quickly.', 'Mobile operators can delay an SMS. The price of a failed SMS goes back to your balance.']],
      ['Your data is yours', ['You can export everything to Excel at any time.']],
      ['Ending', ['You can leave at any time. If rules are broken we may suspend a centre and will tell you why.']]] },
  },
};
export function Legal({ lang, kind }: { lang: Lang; kind: 'privacy' | 'terms' }) {
  const d = DOCS[kind][lang];
  return <><SiteHeader lang={lang} other={`${lang === 'bn' ? '/en' : ''}/${kind}`} /><main className="mx-auto max-w-2xl space-y-8 px-4 py-12"><h1 className="text-4xl font-bold">{d.title}</h1>{d.parts.map(([h, ps]) => <section key={h} className="space-y-2"><h2 className="text-xl font-bold">{h}</h2>{ps.map((p) => <p key={p} className="text-lg">{p}</p>)}</section>)}</main><SiteFooter lang={lang} /></>;
}
