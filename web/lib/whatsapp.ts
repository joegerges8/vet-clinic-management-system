import type { DueReminder } from "@/lib/reminders";

export type ClinicContact = { name: string; phone: string | null };

/** Opens a WhatsApp chat with this number (stored as +961…), with the message typed in if there is one. */
export function whatsappHref(phone: string, message?: string): string {
  const url = `https://wa.me/${phone.replace(/\D/g, "")}`;
  return message ? `${url}?text=${encodeURIComponent(message)}` : url;
}

/** One line per treatment, from "Vaccine due: PCHR · Deworming due: MILBEMAX". */
function treatmentLines(reason: string, vaccine: string, deworming: string): string {
  return reason
    .split(" · ")
    .map((part) => `• ${part.replace(/^Vaccine due: /, `${vaccine}: `).replace(/^Deworming due: /, `${deworming}: `)}`)
    .join("\n");
}

/** What reception sends about a treatment due today: English, then the same in Arabic. */
export function dueTodayMessage(r: DueReminder, clinic: ClinicContact): string {
  const owner = r.ownerName.replace(/\s+/g, " ").trim();
  const pet = r.petName.trim();
  const english = [
    `Hello ${owner},`,
    `This is ${clinic.name}. We hope you and ${pet} are doing well.`,
    `This is a friendly reminder that, according to our records, the following is due today for ${pet}:\n${treatmentLines(r.reason, "Vaccine", "Deworming")}`,
    "Keeping these treatments on schedule is important for continued protection against serious diseases and parasites.",
    `You can visit us today, or reply to this message${clinic.phone ? ` or call us on ${clinic.phone}` : ""} to choose a time that suits you. If this has already been done, please let us know so we can update our records.`,
    `Thank you,\n${clinic.name}`,
  ];
  const arabic = [
    `مرحباً ${owner}،`,
    `معكم ${clinic.name}. نتمنى أن تكونوا بخير أنتم و${pet}.`,
    `نود تذكيركم بأنه، بحسب سجلاتنا، يحين اليوم موعد ما يلي لـ ${pet}:\n${treatmentLines(r.reason, "لقاح", "علاج الديدان")}`,
    "الالتزام بمواعيد هذه العلاجات مهم لاستمرار الحماية من الأمراض الخطيرة والطفيليات.",
    `يمكنكم زيارتنا اليوم، أو الرد على هذه الرسالة${clinic.phone ? ` أو الاتصال بنا على ${clinic.phone}` : ""} لاختيار الوقت المناسب لكم. وإذا سبق أن تم ذلك، يرجى إبلاغنا لتحديث سجلاتنا.`,
    `شكراً لكم،\n${clinic.name}`,
  ];
  return `${english.join("\n\n")}\n\n----------\n\n${arabic.join("\n\n")}`;
}
