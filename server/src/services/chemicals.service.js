// Owner: Yasasmi (Main Admin). The approved chemicals list that customers can see.
// Reads (never changes):
//   inventoryItems      chemicals that are active and approved by the Main Admin
//   complianceDocuments the authority documents linked to each chemical (relatedItemId)
//   pestCategories      to show pest names instead of ids
//
// A document is shown to customers only if ALL of these are true
// ("only verified, relevant, non-expired documents may be shown as verified"):
//   it is active, verified, not expired, linked to the chemical, and "Customers may see" is ticked.
// Customers never see stock, SKU or internal notes: only the fields listed below.
import { createDocumentsService } from "./documents.service.js";

// Order of document types on the page: the authority registration first
const TYPE_ORDER = ["chemical_registration", "certificate", "safety_data_sheet", "company_license", "other"];

export function createChemicalsService(db) {
  const documentsService = createDocumentsService(db); // reuse its expiry rules

  async function listApprovedForCustomers() {
    const [chemicals, pests, documents] = await Promise.all([
      db.collection("inventoryItems").where("itemType", "==", "chemical").get(),
      db.collection("pestCategories").get(),
      documentsService.listAll(),
    ]);

    const pestNames = Object.fromEntries(pests.docs.map((doc) => [doc.id, doc.data().name]));

    // Documents customers may see, grouped by the chemical they belong to
    const byChemical = {};
    for (const doc of documents) {
      const showable =
        doc.status === "active" &&
        doc.verificationStatus === "verified" &&
        doc.expiryState !== "expired" &&
        doc.visibleToCustomer === true &&
        doc.relatedItemId;
      if (!showable) continue;
      (byChemical[doc.relatedItemId] ??= []).push({
        id: doc.id,
        documentType: doc.documentType,
        title: doc.title,
        issuer: doc.issuer || "",                 // the authority, e.g. the pesticide registrar
        referenceNumber: doc.referenceNumber || "",
        expiresAt: doc.expiresAt || null,
      });
    }

    return chemicals.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((item) => item.status === "active" && item.approvalStatus === "approved")
      .map((item) => ({
        id: item.id,
        name: item.name,
        pests: (item.pestCategoryIds || []).map((id) => pestNames[id]).filter(Boolean),
        documents: (byChemical[item.id] || []).sort(
          (a, b) => TYPE_ORDER.indexOf(a.documentType) - TYPE_ORDER.indexOf(b.documentType)
        ),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  return { listApprovedForCustomers };
}
