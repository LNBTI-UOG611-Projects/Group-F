// Owner: Yasasmi (Leader). Service report = the paper a customer keeps after a job.
// It is BUILT from records that already exist, nothing new is stored:
//   treatmentProposals/{inspectionId}  the plan, the customer's consent, the finished treatment
//   siteInspections, serviceRequests, customers, serviceLocations, employees,
//   serviceCategories, pestCategories, settings/company
// A report exists only when the customer accepted the plan AND the employee marked the
// treatment completed. The safety text is the copy saved inside the plan, which came from the
// label / safety data sheet entered by the Main Admin. This file never writes safety text itself.
//
// Each role's router calls it with a "scope", so nobody can read another person's report:
//   { customerId }  a customer: only their own      { employeeId }  an employee: only their own jobs
//   {}              Sub Admin / Main Admin: all

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const toMillis = (value) => (value?.toMillis ? value.toMillis() : 0);
const toIso = (value) => (value?.toDate ? value.toDate().toISOString() : null);

// The five safety checks the employee confirms when finishing (same codes as employee.service.js)
const SAFETY_CHECK_LABELS = {
  explainedToCustomer: "Precautions and stay-out time explained to the customer",
  peoplePetsAway: "Children, other people and pets kept away from the area",
  foodCovered: "Food, dishes and water covered or removed",
  protectiveEquipment: "Protective equipment worn",
  areaLeftSafe: "Area cleaned and left safe",
};

export const isFinished = (plan) => plan.status === "accepted" && plan.treatmentStatus === "completed";

// SR-20261223-A1B2: the day the treatment was finished + the last 4 letters of the inspection id
export function reportNumber(inspectionId, completedAtMillis) {
  const date = new Date(completedAtMillis + 5.5 * 3600 * 1000) // Sri Lanka time
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, "");
  return `SR-${date}-${String(inspectionId).slice(-4).toUpperCase()}`;
}

export function createServiceReportService(db) {
  // Read several documents of one collection once each: { id: data }
  async function readMany(collection, ids) {
    const unique = [...new Set(ids.filter((id) => typeof id === "string" && id && !id.includes("/")))];
    const docs = await Promise.all(unique.map((id) => db.collection(collection).doc(id).get()));
    const map = {};
    docs.forEach((doc, index) => {
      if (doc.exists) map[unique[index]] = doc.data();
    });
    return map;
  }

  // If a scope key is given at all (even null or empty), the plan MUST match it. So a user profile
  // that is missing its customerId/employeeId sees nothing, instead of everything.
  const scopeAllows = (plan, scope) =>
    (!("customerId" in scope) || (Boolean(scope.customerId) && plan.customerId === scope.customerId)) &&
    (!("employeeId" in scope) || (Boolean(scope.employeeId) && plan.assignedEmployeeId === scope.employeeId));

  // A short row for each finished job, newest first
  async function listReports(scope = {}) {
    let query = db.collection("treatmentProposals");
    if ("customerId" in scope) query = query.where("customerId", "==", scope.customerId || "none");
    if ("employeeId" in scope) query = query.where("assignedEmployeeId", "==", scope.employeeId || "none");

    const snapshot = await query.get();
    const plans = snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((plan) => isFinished(plan) && scopeAllows(plan, scope))
      .sort((a, b) => toMillis(b.treatmentCompletedAt) - toMillis(a.treatmentCompletedAt));

    const [customers, locations, employees, services] = await Promise.all([
      readMany("customers", plans.map((p) => p.customerId)),
      readMany("serviceLocations", plans.map((p) => p.locationId)),
      readMany("employees", plans.map((p) => p.assignedEmployeeId)),
      readMany("serviceCategories", plans.map((p) => p.serviceCategoryId)),
    ]);

    return plans.map((plan) => ({
      inspectionId: plan.inspectionId || plan.id,
      reportNumber: reportNumber(plan.inspectionId || plan.id, toMillis(plan.treatmentCompletedAt)),
      completedAt: toIso(plan.treatmentCompletedAt),
      customerName: customers[plan.customerId]?.displayName || "Customer",
      locationName: locations[plan.locationId]?.name || "-",
      serviceName: services[plan.serviceCategoryId]?.name || "Service",
      employeeName: employees[plan.assignedEmployeeId]?.fullName || "-",
    }));
  }

  // The full report of one job. 404 for anything the caller may not see (never says "forbidden",
  // so a customer cannot find out which ids exist).
  async function getReport(inspectionId, scope = {}) {
    if (typeof inspectionId !== "string" || !inspectionId || inspectionId.includes("/")) {
      throw httpError(404, "Service report not found");
    }

    const planDoc = await db.collection("treatmentProposals").doc(inspectionId).get();
    if (!planDoc.exists || !scopeAllows(planDoc.data(), scope)) {
      throw httpError(404, "Service report not found");
    }
    const plan = planDoc.data();
    if (!isFinished(plan)) {
      throw httpError(404, "The report is ready after the treatment is finished");
    }

    const [inspectionDoc, requestDoc, customerDoc, locationDoc, employeeDoc, serviceDoc, companyDoc] =
      await Promise.all([
        db.collection("siteInspections").doc(inspectionId).get(),
        db.collection("serviceRequests").doc(plan.requestId).get(),
        db.collection("customers").doc(plan.customerId).get(),
        db.collection("serviceLocations").doc(plan.locationId).get(),
        db.collection("employees").doc(plan.treatmentCompletedByEmployeeId || plan.assignedEmployeeId).get(),
        db.collection("serviceCategories").doc(plan.serviceCategoryId).get(),
        db.collection("settings").doc("company").get(),
      ]);

    const inspection = inspectionDoc.exists ? inspectionDoc.data() : {};
    const request = requestDoc.exists ? requestDoc.data() : {};
    const customer = customerDoc.exists ? customerDoc.data() : {};
    const location = locationDoc.exists ? locationDoc.data() : {};
    const employee = employeeDoc.exists ? employeeDoc.data() : {};
    const company = companyDoc.exists ? companyDoc.data() : {};

    const pests = await readMany("pestCategories", request.pestCategoryIds || []);
    const checks = Array.isArray(plan.precautionsChecked) ? plan.precautionsChecked : [];

    return {
      reportNumber: reportNumber(inspectionId, toMillis(plan.treatmentCompletedAt)),
      issuedAt: toIso(plan.treatmentCompletedAt),
      company: {
        name: "PCI Colombo (Pvt) Ltd",
        hotline: company.hotline ?? null,
        email: company.email ?? null,
        address: company.address ?? null,
      },
      customer: { name: customer.displayName || "Customer", contactNumber: customer.contactNumber || null },
      location: {
        name: location.name || "-",
        address: [location.addressLine1, location.city].filter(Boolean).join(", ") || null,
        contactPerson: location.contactPerson || null,
      },
      service: {
        id: plan.serviceCategoryId,
        name: serviceDoc.exists ? serviceDoc.data().name : plan.serviceCategoryId === "other" ? "Other service" : "Service",
      },
      pests: (request.pestCategoryIds || []).map((id) => pests[id]?.name).filter(Boolean),
      request: { description: request.description || "", priority: request.priority || null },
      inspection: {
        scheduledAt: toIso(inspection.scheduledAt),
        startedAt: toIso(inspection.startedAt),
        completedAt: toIso(inspection.completedAt),
        findings: inspection.findings || "",
        severity: inspection.severity || null,
      },
      treatment: {
        planVersion: plan.version,
        acceptedAt: toIso(plan.decidedAt),
        completedAt: toIso(plan.treatmentCompletedAt),
        technician: { name: employee.fullName || "-", code: employee.employeeCode || null },
        // Copied into the plan when the Sub Admin made it (from the label / safety data sheet)
        chemicals: (plan.items || []).map((item) => ({
          name: item.name,
          activeIngredient: item.activeIngredient || "",
          hazardLevel: item.hazardLevel || null,
          sideEffects: item.sideEffects || "",
          precautions: item.precautions || "",
          firstAid: item.firstAid || "",
        })),
        precautionSummary: plan.precautionSummary || "",
        reEntryHours: plan.reEntryHours ?? null,
        warnings: plan.warnings || [],
        safetyChecks: checks.filter((key) => SAFETY_CHECK_LABELS[key]).map((key) => SAFETY_CHECK_LABELS[key]),
      },
    };
  }

  return { listReports, getReport };
}
