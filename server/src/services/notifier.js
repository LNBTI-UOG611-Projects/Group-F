// Owner: Yasasmi (Leader). ONE shared notifier for the whole server (real database + real email).
// Other services and routes use it like this (it never throws):
//   import { notifier } from "../services/notifier.js";
//   await notifier.notifyCustomer(customerId, { type: "invoice_created", title: "...", message: "...", link: "/customer/invoices/x", email: true });
import { db } from "../config/firebaseAdmin.js";
import { sendMail } from "../config/mailer.js";
import { createNotificationsService } from "./notifications.service.js";

export const notifier = createNotificationsService(db, { sendEmail: sendMail });
