// Owner: Yasasmi. The words of the privacy policy, kept apart from the page so they are easy to read and change.
// When you change the meaning of this text, also change POLICY_VERSION in server/src/services/privacy.service.js
// (customers are then asked to accept it again) and POLICY_DATE below.
export const POLICY_DATE = "30 December 2026"; // must match POLICY_VERSION "2026-12-30" on the server

export const SECTIONS = [
  {
    title: "Who we are",
    body: [
      "Pest Control In Colombo (Pvt) Ltd (PCI Colombo) provides pest control, fumigation, disinfection and facility maintenance in Sri Lanka. This website and app let you ask for a service, follow it and pay for it. PCI Colombo decides why and how your personal data is used here.",
    ],
  },
  {
    title: "What we collect",
    list: [
      "Your account: name, email address and a password (or your Google sign-in). Your phone number if you are a customer.",
      "Your places: the name, address, contact person and notes of each place we visit.",
      "Your requests: what you need, the pests, preferred dates, photos you upload, and household details you choose to give us, such as children, pets or health conditions at the property. We use these only to choose a safe treatment.",
      "Our work for you: inspection findings, treatment plans and the chemicals used, quotations, invoices, payments you made, service reports and any review you write.",
      "Messages from the system: your notifications, and a record of the privacy choices and requests you make.",
      "Security records: when someone signs in with a staff account, and a log of who changed which record. Passwords, codes and what is typed into forms are never kept in that log.",
    ],
  },
  {
    title: "Why we use it",
    list: [
      "To plan, carry out and report on the service you asked for, safely.",
      "To send quotations and invoices and to record payments.",
      "To tell you about your request, quotation, invoice or payment inside the app and by email. These are service messages. We do not send advertising.",
      "To keep the system secure and to show who changed what.",
    ],
  },
  {
    title: "Who can see it",
    list: [
      "PCI Colombo staff, only the parts their job needs. A technician sees the visit they are assigned to and the safety details for it. Technicians do not see prices or payments.",
      "Other customers never see your data.",
      "Service providers who run the system for us: Google Firebase (sign-in and database) and an email service that delivers our messages. They handle data only to run the service.",
      "On our public home page we may show a review you wrote, only after PCI Colombo approves it, with your first name and the first letter of your last name. Never your phone number or email.",
      "We do not sell your data.",
    ],
  },
  {
    title: "How long we keep it",
    body: [
      "We keep your account while you use our service. Invoices, payment records and service reports are business records, so we keep them even if you close your account. How long we keep each kind of record is for PCI Colombo to confirm before this system is used for real.",
    ],
  },
  {
    title: "How we protect it",
    list: [
      "Every page and every request checks who you are and what your role may see. Customers can only open their own records.",
      "Staff accounts need an emailed two-step code.",
      "Changes made by signed-in people are recorded so they can be checked later.",
    ],
  },
  {
    title: "Your choices and rights",
    body: ["You can do all of this yourself under My privacy after you sign in:"],
    list: [
      "See which version of this policy you accepted.",
      "Download a copy of the personal data we keep about you.",
      "Ask us to correct something that is wrong.",
      "Ask us to delete your account. We close your account and stop using your data, but we must keep invoices and service reports.",
      "If you do not agree with this policy, you can stop using the service and ask us to close your account.",
    ],
    after: "We aim to answer every request within 14 days. If you are not happy with our answer, you can complain to the Data Protection Authority of Sri Lanka, which the Personal Data Protection Act, No. 9 of 2022 sets up.",
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes in a way that matters, the date above changes and customers are asked to read and accept it again the next time they sign in."],
  },
];
