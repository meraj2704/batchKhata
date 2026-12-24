'use client';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Empty, Load, Page } from '@/components/app/bits';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

type Json = string | number | boolean | null | undefined | Json[] | { [k: string]: Json };
interface Row { id: string; actorName: string; action: string; oldValue: Json; newValue: Json; createdAt: string }
export default function History() {
  const i = useI18n();
  const { t, n, taka, time, month, date } = i;
  const student = useSearchParams().get('student');
  const [page, setPage] = useState(1);
  const q = useApi<{ total: number; rows: Row[] }>(`/centre/audit?page=${page}${student ? `&studentId=${student}` : ''}`);
  const action: Record<string, string> = {
    'payment.create': t('ফি জমা', 'Payment'), 'payment.reverse': t('পেমেন্ট বাতিল', 'Payment reversed'), 'due.adjust': t('মাসের বেতন বদল', 'Monthly fee changed'), 'due.writeoff': t('মওকুফ', 'Written off'), 'due.writeoff_undo': t('মওকুফ ফেরত', 'Write-off undone'), 'dues.generate': t('মাসের বেতন তৈরি', 'Monthly dues created'),
    'student.create': t('নতুন শিক্ষার্থী', 'Student added'), 'student.update': t('শিক্ষার্থীর তথ্য বদল', 'Student edited'), 'student.erase': t('ব্যক্তিগত তথ্য মোছা', 'Personal data deleted'), 'student.leave': t('চলে গেছে', 'Student left'), 'enrolment.create': t('ব্যাচে যোগ', 'Joined batch'), 'enrolment.leave': t('ব্যাচ ছেড়েছে', 'Left batch'), 'enrolment.move': t('ব্যাচ বদল', 'Changed batch'), 'enrolment.discount': t('ছাড় বদল', 'Discount changed'),
    'batch.create': t('নতুন ব্যাচ', 'Batch added'), 'batch.update': t('ব্যাচ বদল', 'Batch edited'), 'batch.archive': t('ব্যাচ বন্ধ', 'Batch closed'), 'attendance.confirm': t('হাজিরা', 'Attendance'), 'exam.create': t('নতুন পরীক্ষা', 'Exam added'), 'exam.update': t('পরীক্ষা বদল', 'Exam edited'), 'exam.delete': t('পরীক্ষা মোছা', 'Exam deleted'), 'exam.marks': t('নম্বর', 'Marks'),
    'member.invite': t('আমন্ত্রণ', 'Invitation'), 'member.join': t('যোগ দিয়েছেন', 'Joined'), 'member.update': t('স্টাফ বদল', 'Staff changed'), 'centre.create': t('সেন্টার খোলা', 'Centre created'), 'centre.update': t('সেটিংস বদল', 'Settings changed'), 'centre.export': t('ডেটা ডাউনলোড', 'Data exported'), 'centre.suspend': t('সেন্টার বন্ধ', 'Centre suspended'), 'centre.unsuspend': t('সেন্টার চালু', 'Centre opened again'),
    'sample.load': t('নমুনা তথ্য যোগ', 'Sample data added'), 'sample.remove': t('নমুনা তথ্য মোছা', 'Sample data removed'), 'sms.template': t('এসএমএসের লেখা বদল', 'SMS text changed'), 'sms.topup': t('এসএমএস টপ-আপ', 'SMS top-up'), 'subscription.create': t('প্ল্যানের পেমেন্ট', 'Plan payment'),
  };
  const label: Record<string, string> = {
    amountPaisa: t('টাকা', 'amount'), duePaisa: t('বাকি', 'due'), advancePaisa: t('অগ্রিম', 'advance'), paidPaisa: t('জমা', 'paid'), writtenOffPaisa: t('মওকুফ', 'written off'), feePaisa: t('বেতন', 'fee'), discountPaisa: t('ছাড়', 'discount'), openingDuePaisa: t('আগের বকেয়া', 'old due'), balancePaisa: t('ব্যালেন্স', 'balance'), lowBalancePaisa: t('সতর্ক সীমা', 'warning level'),
    reason: t('কারণ', 'reason'), discountReason: t('ছাড়ের কারণ', 'discount reason'), receiptNo: t('রসিদ', 'receipt'), month: t('মাস', 'month'), batch: t('ব্যাচ', 'batch'), name: t('নাম', 'name'), date: t('তারিখ', 'date'), absent: t('অনুপস্থিত', 'absent'), total: t('মোট', 'total'), method: t('মাধ্যম', 'method'), count: t('সংখ্যা', 'count'), no: t('নম্বর', 'number'), startDate: t('শুরু', 'start'), endDate: t('শেষ', 'end'), billFromMonth: t('বেতন শুরু', 'charged from'),
    className: t('শ্রেণি', 'class'), school: t('স্কুল', 'school'), guardianName: t('অভিভাবক', 'guardian'), guardianPhone: t('ফোন', 'phone'), phone: t('ফোন', 'phone'), subject: t('বিষয়', 'subject'), days: t('দিন', 'days'), startTime: t('শুরু', 'starts'), endTime: t('শেষ', 'ends'), fullMarks: t('পূর্ণমান', 'full marks'), role: t('দায়িত্ব', 'role'), active: t('চালু', 'active'), status: t('অবস্থা', 'status'),
    smsOptOut: t('এসএমএস বন্ধ', 'SMS off'), smsName: t('এসএমএসে নাম', 'SMS name'), area: t('এলাকা', 'area'), address: t('ঠিকানা', 'address'), smsLang: t('এসএমএসের ভাষা', 'SMS language'), autoAbsenceSms: t('অনুপস্থিতির এসএমএস', 'absence SMS'), autoReceiptSms: t('রসিদ এসএমএস', 'receipt SMS'), type: t('ধরন', 'type'), text: t('লেখা', 'text'), amount: t('টাকা', 'amount'), plan: t('প্ল্যান', 'plan'), months: t('মাস', 'months'), created: t('নতুন', 'created'), from: t('আগের', 'from'), to: t('নতুন', 'to'),
  };
  const show = (k: string, v: Json): string => typeof v === 'number' ? (k.endsWith('Paisa') ? taka(v) : n(v)) : typeof v === 'boolean' ? (v ? t('হ্যাঁ', 'yes') : t('না', 'no')) : typeof v === 'string' && /^\d{4}-\d\d$/.test(v) ? month(v) : typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? date(v) : Array.isArray(v) ? t(`${n(v.length)}টি`, `${v.length} items`) : typeof v === 'object' && v ? '' : String(v);
  const lines = (r: Row) => {
    if (Array.isArray(r.newValue)) return [show('', r.newValue)];
    const o = (r.oldValue ?? {}) as Record<string, Json>, w = (r.newValue ?? {}) as Record<string, Json>;
    return [...new Set([...Object.keys(o), ...Object.keys(w)])].filter((k) => !/Id$/.test(k) && !(o[k] == null && w[k] == null) && !(k in o && k in w && o[k] === w[k])).map((k) => `${label[k] ?? k}: ${k in o && k in w ? `${show(k, o[k])} → ${show(k, w[k])}` : show(k, k in w ? w[k] : o[k])}`);
  };
  return (
    <Page wide title={t('পরিবর্তনের ইতিহাস', 'Change history')} back={student ? `/app/students/${student}` : '/app/more'}>
      <Load q={q}>{(d) => !d.rows.length ? <Empty>{t('কোনো ইতিহাস নেই।', 'No history.')}</Empty> : (
        <><ul className="khata">{d.rows.map((r) => <li key={r.id} className="px-4 py-3"><div className="flex flex-wrap justify-between gap-x-3"><b>{action[r.action] ?? r.action}</b><span className="text-sm text-muted-foreground">{r.actorName === 'System' ? t('স্বয়ংক্রিয়', 'Automatic') : r.actorName}, {time(r.createdAt)}</span></div><p className="tnum text-sm break-words">{lines(r).join(' · ')}</p></li>)}</ul>
          {d.total > 50 && <div className="flex items-center justify-between"><Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>{t('নতুন', 'Newer')}</Button><span className="tnum">{n(page)}/{n(Math.ceil(d.total / 50))}</span><Button variant="outline" disabled={page * 50 >= d.total} onClick={() => setPage(page + 1)}>{t('পুরোনো', 'Older')}</Button></div>}</>
      )}</Load>
    </Page>
  );
}
