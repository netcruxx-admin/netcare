"""One fully-populated demo tenant.

Separate from ``seed.py`` on purpose: that module bootstraps the *platform* (the
single superadmin) and must stay fast and side-effect-free on every boot. This
module builds a rich demo hospital for product demos and is run explicitly via
``npm run db:demo``, never on boot, so a developer's real data is never joined
by a fake hospital they did not ask for.

Everything is created with the real ORM models, so the demo exercises the same
schema and constraints a live tenant does. The seed is idempotent: it keys on the
hospital's subdomain and leaves early when the tenant already exists, so running
it twice is a no-op rather than a duplicate.
"""

from datetime import datetime, timedelta, timezone
import random

from sqlalchemy.orm import Session

from . import consent as consent_lib
from . import models
from .auth import hash_password
from .provisioning import provision_hospital
from .utils import new_id, now_iso

DEMO_SUBDOMAIN = "demo"
DEMO_HOSPITAL_ID = "hosp-demo"
DEMO_PASSWORD = "demo123"

_MODULES = {
    "lab": True,
    "pharmacy": True,
    "nursing": True,
    "payments": True,
    "medicalRecords": True,
    "telemedicine": True,
    "anc": True,
    "specialties": True,
    "ipd": True,
}

_LEGAL = {
    "legal_name": "NetCare Health Services Pvt Ltd",
    "entity_type": "private_limited",
    "ownership": "private",
    "registration_no": "KA/CEA/2024/045678",
    "registration_authority": "District Health Officer, Bengaluru Urban",
    "registration_valid_till": "2028-03-31",
    "pan": "AAACN1234F",
    "gstin": "29AAACN1234F1Z5",
    "hfr_id": "HFR-KA-0001234",
    "nabh_status": "entry_level",
    "nabh_valid_till": "2027-12-31",
    "onboarding_status": "verified",
    "go_live_date": "2024-01-15",
}

_PROFILE = {
    "address_line1": "42, MG Road",
    "address_line2": "Near Trinity Metro Station",
    "city": "Bengaluru",
    "district": "Bengaluru Urban",
    "state": "Karnataka",
    "pincode": "560001",
    "country": "India",
    "phone_primary": "+918026001234",
    "phone_secondary": "+918026001235",
    "phone_emergency": "+918026009999",
    "email": "info@demo.example.com",
    "website": "https://demo.example.com",
    "owner_name": "NetCare Health Services Pvt Ltd",
    "owner_phone": "+919845010000",
    "owner_email": "owner@demo.example.com",
    "medical_director_name": "Dr. Rohan Mehta",
    "medical_director_reg_no": "KMC-12345",
    "medical_director_council": "Karnataka Medical Council",
    "medical_director_qualification": "MBBS, MD (Medicine), DM (Cardiology)",
    "facility_type": "hospital",
    "bed_count": 50,
    "icu_beds": 6,
    "nicu_beds": 4,
    "emergency_beds": 6,
    "operation_theatres": 3,
    "ambulance_count": 2,
    "has_pharmacy": True,
    "has_lab": True,
    "has_radiology": True,
    "has_blood_bank": True,
    "has_emergency": True,
    "has_ambulance": True,
    "specialties": [
        "General Medicine",
        "Cardiology",
        "Orthopedics",
        "Obstetrics & Gynecology",
        "Pediatrics",
        "Dermatology",
        "ENT",
        "Ophthalmology",
        "Emergency",
        "Radiology",
    ],
    "timezone": "Asia/Kolkata",
    "locale": "en-IN",
    "financial_year_start": "04-01",
    "opd_hours": {
        "mon": {"open": "09:00", "close": "20:00", "closed": False},
        "tue": {"open": "09:00", "close": "20:00", "closed": False},
        "wed": {"open": "09:00", "close": "20:00", "closed": False},
        "thu": {"open": "09:00", "close": "20:00", "closed": False},
        "fri": {"open": "09:00", "close": "20:00", "closed": False},
        "sat": {"open": "09:00", "close": "18:00", "closed": False},
        "sun": {"open": "09:00", "close": "14:00", "closed": False},
    },
    "weekly_off": [],
    "appointment_slot_minutes": 15,
    "lunch_break_start": "13:00",
    "lunch_break_end": "14:00",
    "invoice_prefix": "NCH",
    "invoice_series_start": 1001,
    "mrn_prefix": "MRN",
    "mrn_format": "{prefix}-{seq:06d}",
}

_SUBSCRIPTION = {
    "plan": "enterprise",
    "status": "active",
    "billing_cycle": "monthly",
    "price": 24999.0,
    "currency": "INR",
    "started_on": "2024-01-15",
    "trial_ends_on": "",
    "renews_on": "2026-12-15",
    "max_users": 0,
    "max_doctors": 0,
    "max_beds": 0,
    "billing_contact_name": "NetCare Finance",
    "billing_contact_email": "billing@demo.example.com",
    "billing_contact_phone": "+918026001234",
    "billing_address": "42, MG Road, Bengaluru 560001",
    "billing_gstin": "29AAACN1234F1Z5",
}

_LICENCES = [
    {"type": "clinical_establishment", "number": "CEA/KA/2024/045678", "issuing_authority": "District Health Officer, Bengaluru Urban", "issued_on": "2024-01-15", "expires_on": "2028-03-31", "status": "active"},
    {"type": "fire_safety", "number": "FS/2024/77881", "issuing_authority": "Karnataka Fire & Emergency Services", "issued_on": "2024-01-10", "expires_on": "2027-01-09", "status": "active"},
    {"type": "biomedical_waste", "number": "BMW/2024/0912", "issuing_authority": "Karnataka State Pollution Control Board", "issued_on": "2024-01-20", "expires_on": "2026-12-31", "status": "active"},
    {"type": "drug_licence", "number": "KA-DL-20/2024/334455", "issuing_authority": "Karnataka Drugs Control Administration", "issued_on": "2024-02-01", "expires_on": "2029-01-31", "status": "active"},
    {"type": "nabl", "number": "NABL-MC-7781", "issuing_authority": "NABL", "issued_on": "2024-06-15", "expires_on": "2026-06-14", "status": "active"},
    {"type": "pcpndt", "number": "PC-PNDT/KA/2024/1122", "issuing_authority": "District Appropriate Authority (PC-PNDT)", "issued_on": "2024-03-05", "expires_on": "2027-03-04", "status": "active"},
    {"type": "aerb", "number": "AERB/KA/2024/5566", "issuing_authority": "Atomic Energy Regulatory Board", "issued_on": "2024-03-12", "expires_on": "2029-03-11", "status": "active"},
    {"type": "blood_bank", "number": "BB/KA/2024/2211", "issuing_authority": "CDSCO", "issued_on": "2024-04-01", "expires_on": "2029-03-31", "status": "active"},
    {"type": "trade_licence", "number": "BBMP/TL/2024/998877", "issuing_authority": "Bruhat Bengaluru Mahanagara Palike", "issued_on": "2024-01-05", "expires_on": "2025-03-31", "status": "expired"},
]

_DOCTORS = [
    ("General Medicine", "Dr. Ananya Iyer", "MBBS, MD (General Medicine)", "Internal Medicine", 12),
    ("Cardiology", "Dr. Rohan Mehta", "MBBS, MD (Medicine), DM (Cardiology)", "Interventional Cardiology", 15),
    ("Orthopedics", "Dr. Vikram Singh", "MBBS, MS (Orthopedics)", "Joint Replacement", 11),
    ("Obstetrics & Gynecology", "Dr. Priya Nair", "MBBS, DGO, DNB (ObGyn)", "High-Risk Pregnancy", 14),
    ("Pediatrics", "Dr. Kavita Rao", "MBBS, MD (Pediatrics)", "Neonatology", 10),
    ("Dermatology", "Dr. Suresh Menon", "MBBS, MD (Dermatology)", "Clinical Dermatology", 9),
    ("ENT", "Dr. Arjun Kapoor", "MBBS, MS (ENT)", "Otology", 8),
    ("Ophthalmology", "Dr. Meera Pillai", "MBBS, MS (Ophthalmology)", "Cataract & Refractive", 13),
    ("Emergency", "Dr. Farhan Khan", "MBBS, MEM", "Emergency Medicine", 7),
    ("Radiology", "Dr. Neha Shah", "MBBS, MD (Radiology)", "Cross-sectional Imaging", 10),
]

_PATIENTS = [
    {"name": "Anita Desai", "gender": "female", "dob": "1985-03-12", "blood": "O+", "phone": "+919845010001", "chronic": "Hypertension", "allergies": "Penicillin"},
    {"name": "Rajesh Kumar", "gender": "male", "dob": "1978-07-22", "blood": "B+", "phone": "+919845010002", "chronic": "Type 2 Diabetes", "allergies": ""},
    {"name": "Sunita Reddy", "gender": "female", "dob": "1990-11-05", "blood": "A+", "phone": "+919845010003", "chronic": "", "allergies": "Sulfa drugs"},
    {"name": "Mohammed Ali", "gender": "male", "dob": "1965-01-30", "blood": "O-", "phone": "+919845010004", "chronic": "Coronary artery disease", "allergies": ""},
    {"name": "Lakshmi Venkatesh", "gender": "female", "dob": "1992-06-18", "blood": "AB+", "phone": "+919845010005", "chronic": "", "allergies": ""},
    {"name": "Suresh Patil", "gender": "male", "dob": "1982-09-09", "blood": "B-", "phone": "+919845010006", "chronic": "Asthma", "allergies": "Aspirin"},
    {"name": "Priya Menon", "gender": "female", "dob": "1995-12-25", "blood": "O+", "phone": "+919845010007", "chronic": "Hypothyroidism", "allergies": ""},
    {"name": "Arvind Nair", "gender": "male", "dob": "1970-04-14", "blood": "A-", "phone": "+919845010008", "chronic": "Hypertension", "allergies": ""},
    {"name": "Kavitha Rao", "gender": "female", "dob": "1988-02-28", "blood": "B+", "phone": "+919845010009", "chronic": "", "allergies": "Ibuprofen"},
    {"name": "Ramesh Babu", "gender": "male", "dob": "1958-10-03", "blood": "O+", "phone": "+919845010010", "chronic": "COPD", "allergies": ""},
    {"name": "Divya Sharma", "gender": "female", "dob": "1998-08-15", "blood": "A+", "phone": "+919845010011", "chronic": "", "allergies": ""},
    {"name": "Harish Chandra", "gender": "male", "dob": "1975-05-20", "blood": "B+", "phone": "+919845010012", "chronic": "Chronic kidney disease", "allergies": ""},
    {"name": "Meera Joshi", "gender": "female", "dob": "1991-03-08", "blood": "AB-", "phone": "+919845010013", "chronic": "", "allergies": ""},
    {"name": "Vikram Malhotra", "gender": "male", "dob": "1980-12-12", "blood": "O+", "phone": "+919845010014", "chronic": "", "allergies": "Penicillin"},
    {"name": "Shobha Devi", "gender": "female", "dob": "1962-07-01", "blood": "O+", "phone": "+919845010015", "chronic": "Diabetes, Hypertension", "allergies": ""},
    {"name": "Prakash Hegde", "gender": "male", "dob": "1987-06-30", "blood": "A+", "phone": "+919845010016", "chronic": "", "allergies": ""},
    {"name": "Nandini Rao", "gender": "female", "dob": "1994-09-21", "blood": "B+", "phone": "+919845010017", "chronic": "Anemia", "allergies": ""},
    {"name": "Deepak Nair", "gender": "male", "dob": "1972-11-11", "blood": "O-", "phone": "+919845010018", "chronic": "Hypertension", "allergies": ""},
]

_STAFF = [
    ("nurse", "Anita D'Souza", "nurse@demo.example.com"),
    ("nurse", "Rajesh Kumar", "nurse2@demo.example.com"),
    ("lab", "Lakshmi Raman", "lab@demo.example.com"),
    ("pharmacist", "Prakash Hegde", "pharmacy@demo.example.com"),
    ("receptionist", "Sunita Reddy", "reception@demo.example.com"),
]

_WARDS = [
    {"name": "General Ward", "ward_type": "general", "floor": "1st Floor", "count": 8, "rate": 1200, "prefix": "GW"},
    {"name": "ICU", "ward_type": "icu", "floor": "2nd Floor", "count": 4, "rate": 4500, "prefix": "ICU"},
    {"name": "Maternity Ward", "ward_type": "maternity", "floor": "3rd Floor", "count": 6, "rate": 2000, "prefix": "MAT"},
    {"name": "Private Rooms", "ward_type": "private", "floor": "4th Floor", "count": 4, "rate": 3500, "prefix": "PR"},
    {"name": "Pediatric Ward", "ward_type": "general", "floor": "2nd Floor", "count": 6, "rate": 1500, "prefix": "PED"},
]

_MEDICINES = [
    {"name": "Paracetamol 650mg", "category": "Analgesic", "form": "Tablet", "strength": "650 mg", "price": 25.0, "stock": 500, "unit": "strip"},
    {"name": "Amoxicillin 500mg", "category": "Antibiotic", "form": "Capsule", "strength": "500 mg", "price": 90.0, "stock": 300, "unit": "strip"},
    {"name": "Azithromycin 250mg", "category": "Antibiotic", "form": "Tablet", "strength": "250 mg", "price": 120.0, "stock": 200, "unit": "strip"},
    {"name": "Cetirizine 10mg", "category": "Antihistamine", "form": "Tablet", "strength": "10 mg", "price": 35.0, "stock": 400, "unit": "strip"},
    {"name": "Pantoprazole 40mg", "category": "Gastro", "form": "Tablet", "strength": "40 mg", "price": 110.0, "stock": 250, "unit": "strip"},
    {"name": "Metformin 500mg", "category": "Antidiabetic", "form": "Tablet", "strength": "500 mg", "price": 45.0, "stock": 350, "unit": "strip"},
    {"name": "Amlodipine 5mg", "category": "Cardiac", "form": "Tablet", "strength": "5 mg", "price": 55.0, "stock": 300, "unit": "strip"},
    {"name": "Atorvastatin 20mg", "category": "Cardiac", "form": "Tablet", "strength": "20 mg", "price": 95.0, "stock": 220, "unit": "strip"},
    {"name": "Ibuprofen 400mg", "category": "Analgesic", "form": "Tablet", "strength": "400 mg", "price": 40.0, "stock": 280, "unit": "strip"},
    {"name": "Ondansetron 4mg", "category": "Antiemetic", "form": "Tablet", "strength": "4 mg", "price": 60.0, "stock": 180, "unit": "strip"},
    {"name": "Salbutamol Inhaler", "category": "Respiratory", "form": "Inhaler", "strength": "100 mcg/puff", "price": 240.0, "stock": 60, "unit": "unit"},
    {"name": "Insulin Glargine", "category": "Antidiabetic", "form": "Injection", "strength": "100 IU/mL", "price": 850.0, "stock": 40, "unit": "vial"},
    {"name": "Vitamin D3 60K", "category": "Supplement", "form": "Capsule", "strength": "60,000 IU", "price": 150.0, "stock": 120, "unit": "strip"},
    {"name": "ORS Sachet", "category": "Rehydration", "form": "Powder", "strength": "21 g", "price": 20.0, "stock": 600, "unit": "sachet"},
    {"name": "Dolo 650", "category": "Analgesic", "form": "Tablet", "strength": "650 mg", "price": 30.0, "stock": 450, "unit": "strip"},
]

_INJECTABLES = [
    {"name": "Ceftriaxone 1g", "category": "antibiotic", "form": "vial", "strength": "1 g", "route": "IV", "price": 120.0, "stock": 80, "unit": "vial"},
    {"name": "Amikacin 500mg", "category": "antibiotic", "form": "vial", "strength": "500 mg", "route": "IV", "price": 75.0, "stock": 60, "unit": "vial"},
    {"name": "Tetanus Toxoid", "category": "vaccine", "form": "ampoule", "strength": "0.5 mL", "route": "IM", "price": 30.0, "stock": 100, "unit": "ampoule"},
    {"name": "Regular Insulin", "category": "antidiabetic", "form": "vial", "strength": "100 IU/mL", "route": "SC", "price": 380.0, "stock": 50, "unit": "vial"},
    {"name": "Ondansetron 4mg/2mL", "category": "antiemetic", "form": "ampoule", "strength": "4 mg/2 mL", "route": "IV", "price": 25.0, "stock": 90, "unit": "ampoule"},
    {"name": "Adrenaline 1mg/mL", "category": "emergency", "form": "ampoule", "strength": "1 mg/mL", "route": "IM", "price": 40.0, "stock": 70, "unit": "ampoule"},
    {"name": "Hydrocortisone 100mg", "category": "steroid", "form": "vial", "strength": "100 mg", "route": "IV", "price": 90.0, "stock": 55, "unit": "vial"},
    {"name": "Ringer Lactate 500mL", "category": "fluid", "form": "bottle", "strength": "500 mL", "route": "IV", "price": 65.0, "stock": 120, "unit": "bottle"},
]

_LAB_TESTS = [
    {"name": "Complete Blood Count (CBC)", "category": "Hematology", "sample_type": "Whole Blood (EDTA)", "price": 350.0, "turnaround_time": "4 hours", "parameters": [{"name": "Hemoglobin", "unit": "g/dL", "referenceRange": "12.0 - 16.0"}, {"name": "WBC", "unit": "/mm3", "referenceRange": "4000 - 11000"}, {"name": "Platelets", "unit": "/mm3", "referenceRange": "150000 - 450000"}]},
    {"name": "Fasting Blood Sugar", "category": "Biochemistry", "sample_type": "Serum", "price": 150.0, "turnaround_time": "4 hours", "parameters": [{"name": "Glucose (Fasting)", "unit": "mg/dL", "referenceRange": "70 - 100"}]},
    {"name": "HbA1c", "category": "Biochemistry", "sample_type": "Whole Blood (EDTA)", "price": 500.0, "turnaround_time": "8 hours", "parameters": [{"name": "HbA1c", "unit": "%", "referenceRange": "4.0 - 5.6"}]},
    {"name": "Lipid Profile", "category": "Biochemistry", "sample_type": "Serum", "price": 600.0, "turnaround_time": "8 hours", "parameters": [{"name": "Total Cholesterol", "unit": "mg/dL", "referenceRange": "< 200"}, {"name": "LDL", "unit": "mg/dL", "referenceRange": "< 130"}, {"name": "HDL", "unit": "mg/dL", "referenceRange": "> 40"}]},
    {"name": "Liver Function Test", "category": "Biochemistry", "sample_type": "Serum", "price": 550.0, "turnaround_time": "8 hours", "parameters": [{"name": "ALT", "unit": "U/L", "referenceRange": "7 - 56"}, {"name": "AST", "unit": "U/L", "referenceRange": "10 - 40"}]},
    {"name": "Renal Function Test", "category": "Biochemistry", "sample_type": "Serum", "price": 500.0, "turnaround_time": "8 hours", "parameters": [{"name": "Creatinine", "unit": "mg/dL", "referenceRange": "0.6 - 1.2"}, {"name": "Urea", "unit": "mg/dL", "referenceRange": "15 - 45"}]},
    {"name": "Thyroid Profile", "category": "Endocrinology", "sample_type": "Serum", "price": 700.0, "turnaround_time": "12 hours", "parameters": [{"name": "TSH", "unit": "uIU/mL", "referenceRange": "0.4 - 4.0"}, {"name": "Free T4", "unit": "ng/dL", "referenceRange": "0.8 - 1.8"}]},
    {"name": "Urine Routine", "category": "Pathology", "sample_type": "Urine", "price": 200.0, "turnaround_time": "4 hours", "parameters": [{"name": "pH", "unit": "", "referenceRange": "4.5 - 8.0"}, {"name": "Protein", "unit": "", "referenceRange": "Nil"}]},
    {"name": "ECG", "category": "Cardiology", "sample_type": "—", "price": 300.0, "turnaround_time": "30 minutes", "parameters": [{"name": "Rhythm", "unit": "", "referenceRange": "Normal sinus"}]},
    {"name": "Chest X-Ray", "category": "Radiology", "sample_type": "—", "price": 400.0, "turnaround_time": "2 hours", "parameters": []},
]

_CLINICAL = {
    "General Medicine": {
        "reason": "Fever with body ache",
        "diagnosis": "Viral fever",
        "treatment": "Antipyretics and oral hydration.",
        "follow_up": "Review in 3 days if fever persists.",
        "medicines": [("Paracetamol 650mg", "1 tablet", "Twice daily", "3 days"), ("Cetirizine 10mg", "1 tablet", "At night", "3 days")],
        "labs": ["Complete Blood Count (CBC)"],
    },
    "Cardiology": {
        "reason": "Chest discomfort on exertion",
        "diagnosis": "Stable angina",
        "treatment": "Antiplatelet, statin and beta-blocker therapy.",
        "follow_up": "Review in 2 weeks with lipid profile.",
        "medicines": [("Aspirin 75mg", "1 tablet", "Once daily", "30 days"), ("Atorvastatin 20mg", "1 tablet", "At night", "30 days")],
        "labs": ["Lipid Profile", "ECG"],
    },
    "Orthopedics": {
        "reason": "Knee pain after a fall",
        "diagnosis": "Soft tissue contusion, left knee",
        "treatment": "Rest, ice, compression and analgesics.",
        "follow_up": "Review if pain or swelling worsens.",
        "medicines": [("Ibuprofen 400mg", "1 tablet", "Twice daily", "5 days")],
        "labs": ["Chest X-Ray"],
    },
    "Obstetrics & Gynecology": {
        "reason": "Routine antenatal check-up",
        "diagnosis": "Normal pregnancy, second trimester",
        "treatment": "Iron and folic acid supplementation.",
        "follow_up": "Next ANC visit in 4 weeks.",
        "medicines": [("Vitamin D3 60K", "1 capsule", "Weekly", "8 weeks")],
        "labs": ["Complete Blood Count (CBC)", "Urine Routine"],
    },
    "Pediatrics": {
        "reason": "Cough and runny nose",
        "diagnosis": "Upper respiratory tract infection",
        "treatment": "Symptomatic care and fluids.",
        "follow_up": "Review in 5 days if not improving.",
        "medicines": [("Paracetamol 650mg", "Half tablet", "As needed", "3 days")],
        "labs": [],
    },
    "Dermatology": {
        "reason": "Itchy rash on forearms",
        "diagnosis": "Contact dermatitis",
        "treatment": "Topical steroid and antihistamine.",
        "follow_up": "Review in 1 week if rash persists.",
        "medicines": [("Cetirizine 10mg", "1 tablet", "At night", "7 days")],
        "labs": [],
    },
    "ENT": {
        "reason": "Ear pain and discharge",
        "diagnosis": "Acute otitis media",
        "treatment": "Oral antibiotics and analgesics.",
        "follow_up": "Review in 1 week.",
        "medicines": [("Amoxicillin 500mg", "1 capsule", "Three times daily", "7 days")],
        "labs": [],
    },
    "Ophthalmology": {
        "reason": "Blurred vision and eye strain",
        "diagnosis": "Refractive error",
        "treatment": "Corrective lenses advised.",
        "follow_up": "Review in 6 months.",
        "medicines": [],
        "labs": [],
    },
    "Emergency": {
        "reason": "Acute abdominal pain",
        "diagnosis": "Acute gastritis",
        "treatment": "Antacid and antiemetic therapy.",
        "follow_up": "Review with gastroenterology if not settling.",
        "medicines": [("Pantoprazole 40mg", "1 tablet", "Once daily", "7 days"), ("Ondansetron 4mg", "1 tablet", "As needed", "3 days")],
        "labs": ["Complete Blood Count (CBC)"],
    },
    "Radiology": {
        "reason": "Follow-up imaging review",
        "diagnosis": "No acute abnormality",
        "treatment": "Correlate clinically.",
        "follow_up": "As advised by referring physician.",
        "medicines": [],
        "labs": ["Chest X-Ray"],
    },
}


_SLOT_TIMES = [
    "09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM", "11:30 AM", "12:00 PM",
    "02:00 PM", "02:30 PM", "04:00 PM", "05:00 PM", "05:30 PM", "06:00 PM",
]

_VISIT_FEES = {"new": 600.0, "follow_up": 300.0, "emergency": 1000.0}

# Per-doctor workload: (completed, scheduled, cancelled). Deliberately uneven so
# the dashboard reads like a real hospital, not a spreadsheet.
_WORKLOADS = [
    (8, 3, 1),  # General Medicine — busy
    (6, 2, 1),  # Cardiology
    (4, 1, 1),  # Orthopedics
    (7, 3, 0),  # Obstetrics & Gynecology — busy
    (5, 2, 1),  # Pediatrics
    (3, 1, 0),  # Dermatology — light
    (3, 1, 1),  # ENT
    (5, 2, 0),  # Ophthalmology
    (2, 1, 0),  # Emergency — light
    (2, 1, 0),  # Radiology — light
]


def _past_offset(rng: random.Random) -> int:
    """Days *before* today (a negative offset), recent days heavier."""
    offsets = list(range(1, 31))
    weights = [31 - i for i in offsets]
    return _skip_sunday(-rng.choices(offsets, weights=weights, k=1)[0])


def _future_offset(rng: random.Random) -> int:
    offsets = list(range(0, 15))
    weights = [15 - i for i in offsets]
    return _skip_sunday(rng.choices(offsets, weights=weights, k=1)[0])


def _skip_sunday(offset: int) -> int:
    # Step away from today, so a past visit stays in the past and a future one
    # stays in the future.
    day = _today() + timedelta(days=offset)
    if day.weekday() != 6:
        return offset
    return offset + 1 if offset >= 0 else offset - 1


def _visit_type(rng: random.Random, dept_name: str, completed_count: int) -> str:
    if dept_name == "Emergency" and rng.random() < 0.7:
        return "emergency"
    if completed_count == 0:
        return "new"
    return "follow_up" if rng.random() < 0.8 else "new"


def _payment_status(rng: random.Random) -> str:
    r = rng.random()
    if r < 0.82:
        return "completed"
    if r < 0.95:
        return "pending"
    return "failed"


def _iso_at(date_str: str, hour: int, minute: int = 0) -> str:
    dt = datetime.fromisoformat(date_str).replace(hour=hour, minute=minute, tzinfo=timezone.utc)
    return dt.isoformat()


def _pick_patient(rng: random.Random, patients: list, used: set) -> dict:
    unused = [p for p in patients if p["index"] not in used]
    patient = rng.choice(unused if unused else patients)
    used.add(patient["index"])
    return patient


def _today() -> "datetime.date":
    # The hospital's calendar day, not UTC's: seeding before 05:30 IST would
    # otherwise put "today's" appointments on yesterday's date.
    return datetime.now().astimezone().date()


def _date(offset: int) -> str:
    return (_today() + timedelta(days=offset)).isoformat()


def _dt(offset: int, hour: int = 9, minute: int = 0) -> str:
    return _iso_at(_date(offset), hour, minute)


def _aadhaars(count: int) -> list[str]:
    """Unique, plausible-looking 12-digit identity numbers for demo rows.

    Not Verhoeff-validated: these are inserted directly, never through a
    request body, so identity.normalise_aadhaar is not in the path. They only
    need to satisfy the tenant-uniqueness index and look like identity numbers.
    """
    rng = random.Random(20261130)
    out: list[str] = []
    while len(out) < count:
        number = str(rng.randint(2, 9)) + "".join(str(rng.randint(0, 9)) for _ in range(11))
        if number not in out:
            out.append(number)
    return out


def seed_demo(db: Session) -> dict:
    """Create the demo tenant, or report that it already exists."""
    existing = (
        db.query(models.Hospital)
        .filter(models.Hospital.subdomain == DEMO_SUBDOMAIN)
        .first()
    )
    if existing is not None:
        return {"created": False, "hospital_id": existing.id, "subdomain": DEMO_SUBDOMAIN}

    password_hash = hash_password(DEMO_PASSWORD)

    hospital = provision_hospital(
        db,
        name="NetCare Multi-Speciality Hospital",
        subdomain=DEMO_SUBDOMAIN,
        category="multi-specialty",
        hospital_id=DEMO_HOSPITAL_ID,
        tagline="Comprehensive Healthcare",
        currency="INR",
        modules=_MODULES,
        legal=_LEGAL,
        profile=_PROFILE,
        licences=_LICENCES,
        subscription=_SUBSCRIPTION,
        admin_email="admin@demo.example.com",
        admin_password=DEMO_PASSWORD,
        admin_name="Demo Admin",
        admin_phone="+919876543210",
    )

    db.flush()
    hid = hospital.id

    admin = (
        db.query(models.User)
        .filter(models.User.hospital_id == hid, models.User.email == "admin@demo.example.com")
        .first()
    )
    if admin is not None:
        admin.must_change_password = False

    _price_fees(db, hid)

    departments = _department_map(db, hid)
    doctors = _seed_doctors(db, hid, departments, password_hash)
    nurses = _seed_staff(db, hid, password_hash)
    patients = _seed_patients(db, hid, password_hash)
    db.flush()

    _seed_consents(db, hospital, patients)

    pharmacist = (
        db.query(models.User)
        .filter(models.User.hospital_id == hid, models.User.role == "pharmacist")
        .first()
    )
    _seed_catalog(db, hid, pharmacist.id)

    _seed_opd(db, hid, doctors, patients, pharmacist.id)
    _seed_counter_payments(db, hid, patients)
    _seed_specialty_encounters(db, hid, doctors, patients)
    wards = _seed_wards(db, hid)
    _seed_ipd(db, hid, doctors, nurses, patients, wards)
    _seed_maternity(db, hid, doctors, patients)

    db.commit()
    return {"created": True, "hospital_id": hid, "subdomain": DEMO_SUBDOMAIN}


def reset_demo(db: Session) -> bool:
    """Delete the demo tenant so `seed_demo` can rebuild it from scratch.

    The tenant tables cascade off `hospitals`, but audit/consent/session/reset
    rows are deliberately not FK-linked (they must outlive the record they
    describe), so they are removed explicitly by hospital_id.
    """
    hospital = (
        db.query(models.Hospital)
        .filter(models.Hospital.subdomain == DEMO_SUBDOMAIN)
        .first()
    )
    if hospital is None:
        return False

    hid = hospital.id
    for model in (models.AuditLog, models.Consent, models.Session, models.PasswordResetToken):
        db.query(model).filter(model.hospital_id == hid).delete(synchronize_session=False)

    db.delete(hospital)
    db.commit()
    return True


def _price_fees(db: Session, hid: str) -> None:
    prices = {"new": 600.0, "follow_up": 300.0, "emergency": 1000.0}
    for fee in db.query(models.ConsultationFee).filter(models.ConsultationFee.hospital_id == hid).all():
        if fee.visit_type in prices:
            fee.amount = prices[fee.visit_type]


def _department_map(db: Session, hid: str) -> dict[str, models.Department]:
    rows = db.query(models.Department).filter(models.Department.hospital_id == hid).all()
    return {row.name: row for row in rows}


def _seed_doctors(db: Session, hid: str, departments: dict, password_hash: str) -> list[dict]:
    doctors = []
    for index, (dept_name, name, qualification, specialization, experience) in enumerate(_DOCTORS, start=1):
        user = models.User(
            id=new_id("user"),
            hospital_id=hid,
            email=f"doctor{index}@demo.example.com",
            password=password_hash,
            name=name,
            phone=f"+9198760000{index:02d}",
            role="doctor",
            must_change_password=False,
            created_at=now_iso(),
        )
        db.add(user)
        db.flush()
        doctor = models.Doctor(
            id=new_id("doc"),
            hospital_id=hid,
            user_id=user.id,
            department_id=departments[dept_name].id,
            qualification=qualification,
            specialization=specialization,
            experience_years=experience,
            available_slots=[],
            license_number=f"KMC-{20000 + index:05d}",
            medical_council="Karnataka Medical Council",
            registration_year=str(2006 + index),
            verification_status="verified",
        )
        db.add(doctor)
        doctors.append({"user": user, "doctor": doctor, "department": dept_name})
    return doctors


def _seed_staff(db: Session, hid: str, password_hash: str) -> list:
    nurses = []
    for index, (role, name, email) in enumerate(_STAFF, start=1):
        user = models.User(
            id=new_id("user"),
            hospital_id=hid,
            email=email,
            password=password_hash,
            name=name,
            phone=f"+9198760000{30 + index:02d}",
            role=role,
            must_change_password=False,
            created_at=now_iso(),
        )
        db.add(user)
        if role == "nurse":
            nurses.append(user)
    return nurses


def _seed_patients(db: Session, hid: str, password_hash: str) -> list[dict]:
    aadhaars = _aadhaars(len(_PATIENTS))
    patients = []
    for index, spec in enumerate(_PATIENTS, start=1):
        user = models.User(
            id=new_id("user"),
            hospital_id=hid,
            email=f"patient{index}@demo.example.com",
            password=password_hash,
            name=spec["name"],
            phone=spec["phone"],
            role="patient",
            must_change_password=False,
            created_at=now_iso(),
        )
        db.add(user)
        db.flush()
        patient = models.Patient(
            id=new_id("pat"),
            hospital_id=hid,
            user_id=user.id,
            phone=spec["phone"],
            date_of_birth=spec["dob"],
            gender=spec["gender"],
            blood_group=spec["blood"],
            relation_type="",
            relation_name="",
            allergies=spec["allergies"],
            chronic_diseases=spec["chronic"],
            emergency_contact="Family member",
            emergency_phone=spec["phone"],
            emergency_relationship="Relative",
            medical_history=spec["chronic"],
            insurance_provider="",
            insurance_number="",
            documents=[],
            aadhaar_number=aadhaars[index - 1],
            address_line1=f"{index}, Demo Residency",
            city="Bengaluru",
            district="Bengaluru Urban",
            state="Karnataka",
            pincode="560001",
            country="India",
        )
        db.add(patient)
        patients.append({"user": user, "patient": patient, "index": index})
    return patients


def _seed_consents(db: Session, hospital: models.Hospital, patients: list) -> None:
    """The consents a patient gives at registration, through the real recorder.

    Without these every demo patient lands on the "Action required" consent
    gate instead of their dashboard. Required purposes are always given, as the
    sign-up form insists; optional ones are given by some patients and not
    others, the way real people answer them. Per-consultation purposes are
    asked at booking, not here.
    """
    rng = random.Random(20261130 + 500)
    purposes = [
        p for p in consent_lib.available_purposes(db, hospital)
        if p.cadence == consent_lib.CADENCE_PER_PERSON
    ]
    for patient in patients:
        for purpose in purposes:
            if purpose.required or rng.random() < 0.6:
                consent_lib.record(
                    db,
                    tenant_id=hospital.id,
                    subject_user_id=patient["user"].id,
                    purpose=purpose,
                )


def _seed_catalog(db: Session, hid: str, pharmacist_id: str) -> None:
    for med in _MEDICINES:
        medicine_id = new_id("med")
        # The opening stock arrives as a restock, so the ledger explains every
        # unit on the shelf: this row plus the dispenses below sum to `stock`.
        db.add(
            models.InventoryMovement(
                id=new_id("inv"),
                hospital_id=hid,
                medicine_id=medicine_id,
                movement_type="restock",
                quantity=med["stock"],
                reference_id="",
                performed_by=pharmacist_id,
                notes="Opening stock",
                created_at=_dt(-35, 10),
            )
        )
        db.add(
            models.Medicine(
                id=medicine_id,
                hospital_id=hid,
                name=med["name"],
                category=med["category"],
                form=med["form"],
                strength=med["strength"],
                price=med["price"],
                stock=med["stock"],
                lot_number=f"LOT-{random.Random().randint(10000, 99999)}",
                expiry_date=_date(400),
                reorder_level=10,
                location="Pharmacy Rack A",
                unit=med["unit"],
            )
        )

    for inj in _INJECTABLES:
        db.add(
            models.Injectable(
                id=new_id("inj"),
                hospital_id=hid,
                name=inj["name"],
                category=inj["category"],
                form=inj["form"],
                strength=inj["strength"],
                route=inj["route"],
                price=inj["price"],
                stock=inj["stock"],
                reorder_level=10,
                lot_number=f"LOT-{random.Random().randint(10000, 99999)}",
                expiry_date=_date(500),
                location="Pharmacy Cold Storage",
                unit=inj["unit"],
            )
        )

    for test in _LAB_TESTS:
        db.add(
            models.LabTest(
                id=new_id("test"),
                hospital_id=hid,
                name=test["name"],
                category=test["category"],
                sample_type=test["sample_type"],
                price=test["price"],
                turnaround_time=test["turnaround_time"],
                parameters=test["parameters"],
            )
        )


def _seed_opd(db: Session, hid: str, doctors: list, patients: list, pharmacist_id: str) -> None:
    """Appointments and the clinical records that hang off completed ones.

    Workloads, dates, statuses and payment outcomes are deliberately uneven —
    a real hospital has busy departments and quiet ones, and money that has not
    been collected yet.
    """
    appointments: list = []
    db.flush()
    catalogue = {
        m.name.lower(): m
        for m in db.query(models.Medicine).filter(models.Medicine.hospital_id == hid).all()
    }
    pharmacy = {"catalogue": catalogue, "pharmacist_id": pharmacist_id}

    for doc_index, doc in enumerate(doctors):
        dept_name = doc["department"]
        clinical = _CLINICAL[dept_name]
        completed_n, scheduled_n, cancelled_n = _WORKLOADS[doc_index]
        rng = random.Random(20261130 + doc_index)
        used: set = set()
        completed_count = 0

        for _ in range(completed_n):
            patient = _pick_patient(rng, patients, used)
            appt = _add_appointment(
                db, hid, patient, doc, _past_offset(rng), rng.choice(_SLOT_TIMES),
                "completed", _visit_type(rng, dept_name, completed_count),
                clinical["reason"] if completed_count == 0 else f"{clinical['reason']} (follow-up)",
                "receptionist", appointments,
            )
            _add_clinical_trail(db, hid, patient, doc, appt, clinical, rng, pharmacy)
            completed_count += 1

        for _ in range(cancelled_n):
            patient = _pick_patient(rng, patients, used)
            _add_appointment(
                db, hid, patient, doc, _past_offset(rng), rng.choice(_SLOT_TIMES),
                "cancelled", "new", "Cancelled — patient no-show", "receptionist", appointments,
            )

        for _ in range(scheduled_n):
            patient = _pick_patient(rng, patients, used)
            _add_appointment(
                db, hid, patient, doc, _future_offset(rng), rng.choice(_SLOT_TIMES),
                "scheduled", _visit_type(rng, dept_name, 99),
                clinical["reason"], "patient" if rng.random() < 0.5 else "receptionist", appointments,
            )


def _add_appointment(
    db: Session, hid: str, patient: dict, doc: dict, day_offset: int, time: str,
    status: str, visit_type: str, reason: str, booked_by_role: str, appointments: list,
) -> models.Appointment:
    appt = models.Appointment(
        id=new_id("apt"),
        hospital_id=hid,
        patient_id=patient["patient"].id,
        doctor_id=doc["doctor"].id,
        department_id=doc["doctor"].department_id,
        date=_date(day_offset),
        time=time,
        status=status,
        mode="in-person",
        reason=reason,
        notes="",
        visit_type=visit_type,
        follow_up_of=None,
        rescheduled=False,
        booked_by_user_id=patient["user"].id if booked_by_role == "patient" else None,
        booked_by_role=booked_by_role,
        created_at=now_iso(),
    )
    db.add(appt)
    appointments.append(appt)
    return appt


def _add_clinical_trail(
    db: Session, hid: str, patient: dict, doc: dict, appt: models.Appointment,
    clinical: dict, rng: random.Random, pharmacy: dict,
) -> None:
    pid = patient["patient"].id
    did = doc["doctor"].id
    db.flush()
    days_ago = (_today() - datetime.fromisoformat(appt.date).date()).days

    temperature = round(rng.uniform(36.4, 37.3), 1)
    systolic = rng.randint(106, 142)
    diastolic = rng.randint(66, 92)
    heart_rate = rng.randint(62, 98)
    spo2 = rng.randint(95, 100)
    weight = round(rng.uniform(48.0, 92.0), 1)
    height = round(rng.uniform(150.0, 182.0), 1)
    bmi = round(weight / ((height / 100) ** 2), 1)
    pain = rng.choice([0, 0, 0, 1, 2, 3, 4])

    db.add(
        models.Vitals(
            id=new_id("vit"),
            hospital_id=hid,
            appointment_id=appt.id,
            admission_id=None,
            patient_id=pid,
            doctor_id=did,
            temperature=temperature,
            blood_pressure=f"{systolic}/{diastolic}",
            heart_rate=heart_rate,
            respiratory_rate=rng.randint(14, 20),
            weight=weight,
            height=height,
            bmi=bmi,
            spo2=spo2,
            pain_score=pain,
            notes="Within normal limits." if pain == 0 else "Mild discomfort noted.",
            created_at=_iso_at(appt.date, 10, 15),
        )
    )

    db.add(
        models.MedicalRecord(
            id=new_id("rec"),
            hospital_id=hid,
            patient_id=pid,
            appointment_id=appt.id,
            doctor_id=did,
            diagnosis=clinical["diagnosis"],
            treatment_advice=clinical["treatment"],
            follow_up_advice=clinical["follow_up"],
            chief_complaint=clinical["reason"],
            medical_history=patient["patient"].chronic_diseases,
            created_at=_iso_at(appt.date, 10, 20),
        )
    )

    for medicine_name, dosage, frequency, duration in clinical["medicines"]:
        prescription = models.Prescription(
            id=new_id("rx"),
            hospital_id=hid,
            appointment_id=appt.id,
            admission_id=None,
            patient_id=pid,
            doctor_id=did,
            medicine_name=medicine_name,
            dosage=dosage,
            frequency=frequency,
            duration=duration,
            instructions="Take after food.",
            created_at=_iso_at(appt.date, 10, 25),
        )
        db.add(prescription)
        _add_medication_order(db, hid, prescription, appt, days_ago, rng, pharmacy)

    fee = _VISIT_FEES.get(appt.visit_type, 300.0)
    status = _payment_status(rng)
    db.add(
        models.Payment(
            id=new_id("pay"),
            hospital_id=hid,
            appointment_id=appt.id,
            patient_id=pid,
            amount=fee,
            payment_type="consultation",
            status=status,
            payment_method=rng.choice(["cash", "upi", "card"]),
            created_at=_iso_at(appt.date, 12, 0),
        )
    )

    # A visit in the last few days always sends its tests, so the lab has open
    # work on demo day; older visits only sometimes did.
    recent = days_ago <= _RECENT_DAYS
    if clinical.get("labs") and (recent or rng.random() < 0.35):
        _add_lab_order(db, hid, patient, doc, appt, clinical, days_ago, rng)


# Visits this many days old or newer still have open work: medicines not yet
# collected from the pharmacy and lab samples not yet reported.
_RECENT_DAYS = 3


def _add_medication_order(
    db: Session, hid: str, prescription: models.Prescription, appt: models.Appointment,
    days_ago: int, rng: random.Random, pharmacy: dict,
) -> None:
    """The order `POST /prescriptions` raises, so the dispense queue is not empty.

    Recent visits leave it pending for the pharmacist; older ones were
    collected, and those dispenses moved stock exactly as the real endpoint
    does — by the order's quantity, with one ledger row per dispense.
    """
    med = pharmacy["catalogue"].get(prescription.medicine_name.lower())
    quantity = 1 if med is not None and med.unit == "unit" else rng.choice([1, 1, 2, 2, 3])

    if days_ago <= _RECENT_DAYS:
        status = "pending"
    elif rng.random() < 0.1:
        # Bought elsewhere, or the doctor changed their mind.
        status = "cancelled"
    else:
        status = "dispensed"
    # Nothing to count for a medicine the pharmacy does not stock. A recent one
    # waits in the queue for the pharmacist to match; an old one was bought
    # outside, and the order was closed rather than left pending for weeks.
    if med is None and status == "dispensed":
        status = "cancelled"

    order_id = new_id("mord")
    db.add(
        models.MedicationOrder(
            id=order_id,
            hospital_id=hid,
            appointment_id=appt.id,
            admission_id=None,
            patient_id=prescription.patient_id,
            doctor_id=prescription.doctor_id,
            prescription_id=prescription.id,
            medicine_id=med.id if med is not None else None,
            medicine_name=prescription.medicine_name,
            quantity=quantity,
            dosage=prescription.dosage,
            route="Oral",
            frequency=prescription.frequency,
            duration=prescription.duration,
            instructions=prescription.instructions,
            status=status,
            ordered_at=_iso_at(appt.date, 10, 25),
        )
    )

    if status == "dispensed":
        med.stock -= quantity
        db.add(
            models.InventoryMovement(
                id=new_id("inv"),
                hospital_id=hid,
                medicine_id=med.id,
                movement_type="dispense",
                quantity=-quantity,
                reference_id=order_id,
                performed_by=pharmacy["pharmacist_id"],
                created_at=_iso_at(appt.date, rng.randint(11, 18), rng.choice([0, 15, 30, 45])),
            )
        )


def _add_lab_order(
    db: Session, hid: str, patient: dict, doc: dict, appt: models.Appointment,
    clinical: dict, days_ago: int, rng: random.Random,
) -> None:
    test_rows = (
        db.query(models.LabTest)
        .filter(models.LabTest.hospital_id == hid, models.LabTest.name.in_(clinical["labs"]))
        .all()
    )
    if not test_rows:
        return
    items = [{"testId": t.id, "name": t.name, "price": t.price} for t in test_rows]
    # Recent orders are still somewhere in the lab's own pipeline, so the lab
    # technician has an order to carry through to completion on screen.
    if days_ago <= _RECENT_DAYS:
        status = rng.choice(["ordered", "ordered", "sample_collected", "in_progress"])
    else:
        status = "completed"
    order = models.TestOrder(
        id=new_id("tord"),
        hospital_id=hid,
        patient_id=patient["patient"].id,
        doctor_id=doc["doctor"].id,
        appointment_id=appt.id,
        admission_id=None,
        items=items,
        status=status,
        priority="urgent" if status != "completed" and rng.random() < 0.25 else "routine",
        clinical_note=clinical["reason"],
        ordered_at=_iso_at(appt.date, 10, 30),
        updated_at=_iso_at(appt.date, 10, 30) if status == "ordered" else now_iso(),
    )
    db.add(order)
    db.flush()

    if status != "completed":
        return

    for test in test_rows:
        parameters = [
            {"name": p["name"], "value": "—", "unit": p["unit"], "referenceRange": p["referenceRange"], "flag": "normal"}
            for p in (test.parameters or [])
        ]
        db.add(
            models.TestResult(
                id=new_id("tres"),
                hospital_id=hid,
                order_id=order.id,
                test_id=test.id,
                test_name=test.name,
                parameters=parameters,
                remarks="Within normal limits.",
                reported_by="Lakshmi Raman",
                reported_at=now_iso(),
            )
        )


def _seed_counter_payments(db: Session, hid: str, patients: list) -> None:
    """Pharmacy / lab counter sales with no appointment.

    These are the "counter sale" rows the dashboard attributes loosely and dates
    by their own `created_at` — they keep the revenue chart from being a flat
    mirror of the appointment chart.
    """
    rng = random.Random(20261130 + 900)
    for _ in range(14):
        patient = rng.choice(patients)
        amount = round(rng.choice([80, 120, 180, 240, 350, 500, 650, 900, 1200, 1600]), 2)
        db.add(
            models.Payment(
                id=new_id("pay"),
                hospital_id=hid,
                appointment_id=None,
                admission_id=None,
                patient_id=patient["patient"].id,
                amount=amount,
                payment_type=rng.choice(["pharmacy", "lab"]),
                status=_payment_status(rng),
                payment_method=rng.choice(["cash", "upi", "card"]),
                created_at=_iso_at(
                    _date(_past_offset(rng)), rng.randint(9, 18), rng.choice([0, 15, 30, 45])
                ),
            )
        )


def _seed_specialty_encounters(db: Session, hid: str, doctors: list, patients: list) -> None:
    cardiology = next((d for d in doctors if d["department"] == "Cardiology"), None)
    orthopedics = next((d for d in doctors if d["department"] == "Orthopedics"), None)
    if not cardiology or not orthopedics:
        return

    for doc, specialty, data in (
        (cardiology, "cardiology", {
            "presentation": {
                "symptoms": ["Chest pain", "Breathlessness"],
                "nyha_class": "II",
                "risk_factors": ["Hypertension", "Dyslipidemia"],
            },
            "examination": {"heart_rate": 76, "systolic": 138, "diastolic": 88, "spo2": 97, "heart_sounds": "S1 S2", "murmur": "None"},
            "investigations": {"ecg_rhythm": "Normal sinus", "ecg_findings": "No acute changes", "ejection_fraction": 55, "echo_findings": "Mild LVH", "troponin": "Negative"},
        }),
        (orthopedics, "orthopedics", {
            "presentation": {"affected_site": "Left knee", "side": "Left", "mechanism": "Fall", "pain_score": 5},
            "examination": {"range_of_motion": "Reduced flexion", "muscle_power": "4", "swelling": True, "deformity": False, "neurovascular_status": "Intact"},
            "imaging": {"imaging_done": ["X-ray"], "imaging_findings": "No fracture", "fracture_type": "None"},
        }),
    ):
        patient = patients[doctors.index(doc) % len(patients)]
        db.add(
            models.SpecialtyEncounter(
                id=new_id("enc"),
                hospital_id=hid,
                patient_id=patient["patient"].id,
                doctor_id=doc["doctor"].id,
                appointment_id=None,
                specialty=specialty,
                template_version=1,
                data=data,
                created_at=now_iso(),
                updated_at=now_iso(),
            )
        )


def _seed_wards(db: Session, hid: str) -> dict[str, list]:
    from .ipd import seeded_bed_numbers

    wards = {}
    for spec in _WARDS:
        ward = models.Ward(
            id=new_id("ward"),
            hospital_id=hid,
            name=spec["name"],
            ward_type=spec["ward_type"],
            department_id=None,
            floor=spec["floor"],
            description=f"{spec['count']} beds, {spec['ward_type'].replace('_', ' ')}.",
        )
        db.add(ward)
        db.flush()
        beds = []
        for number in seeded_bed_numbers(spec["prefix"], spec["count"]):
            bed = models.Bed(
                id=new_id("bed"),
                hospital_id=hid,
                ward_id=ward.id,
                bed_number=number,
                bed_type=spec["ward_type"],
                daily_rate=spec["rate"],
                status="vacant",
            )
            db.add(bed)
            beds.append(bed)
        wards[spec["name"]] = beds
    return wards


def _seed_ipd(db: Session, hid: str, doctors: list, nurses: list, patients: list, wards: dict) -> None:
    doctor_by_dept = {d["department"]: d for d in doctors}
    nurse = nurses[0] if nurses else None

    stays = [
        {
            "patient": patients[3],
            "doctor": doctor_by_dept["Cardiology"],
            "ward": "ICU",
            "diagnosis": "Acute coronary syndrome",
            "admitted_at": _dt(-3, 8, 30),
            "discharged": False,
        },
        {
            "patient": patients[9],
            "doctor": doctor_by_dept["General Medicine"],
            "ward": "General Ward",
            "diagnosis": "Community-acquired pneumonia",
            "admitted_at": _dt(-2, 12, 0),
            "discharged": False,
        },
        {
            "patient": patients[4],
            "doctor": doctor_by_dept["Obstetrics & Gynecology"],
            "ward": "Maternity Ward",
            "diagnosis": "Term pregnancy, in labour",
            "admitted_at": _dt(-1, 22, 0),
            "discharged": False,
        },
        {
            "patient": patients[0],
            "doctor": doctor_by_dept["General Medicine"],
            "ward": "General Ward",
            "diagnosis": "Hypertensive urgency",
            "admitted_at": _dt(-9, 10, 0),
            "discharged": True,
        },
        {
            "patient": patients[12],
            "doctor": doctor_by_dept["Orthopedics"],
            "ward": "Private Rooms",
            "diagnosis": "Intertrochanteric fracture, post-op",
            "admitted_at": _dt(-14, 9, 0),
            "discharged": True,
        },
    ]

    for seq, stay in enumerate(stays, start=1):
        beds = wards[stay["ward"]]
        bed = beds[seq % len(beds)]
        patient = stay["patient"]
        doctor = stay["doctor"]

        if stay["discharged"]:
            bed.status = "vacant"
            admission = models.Admission(
                id=new_id("adm"),
                hospital_id=hid,
                admission_number=f"ADM-{2026000 + seq}",
                patient_id=patient["patient"].id,
                doctor_id=doctor["doctor"].id,
                referring_doctor_id=None,
                ward_id=bed.ward_id,
                bed_id=bed.id,
                admission_type="emergency" if seq == 4 else "planned",
                status="discharged",
                provisional_diagnosis=stay["diagnosis"],
                billing_mode="advance",
                admitted_by_user_id=None,
                admitted_by_role="admin",
                admitted_at=stay["admitted_at"],
                discharged_at=_dt(-9 + seq, 11, 0),
                created_at=stay["admitted_at"],
            )
        else:
            bed.status = "occupied"
            admission = models.Admission(
                id=new_id("adm"),
                hospital_id=hid,
                admission_number=f"ADM-{2026000 + seq}",
                patient_id=patient["patient"].id,
                doctor_id=doctor["doctor"].id,
                referring_doctor_id=None,
                ward_id=bed.ward_id,
                bed_id=bed.id,
                admission_type="emergency" if seq == 1 else "planned",
                status="admitted",
                provisional_diagnosis=stay["diagnosis"],
                billing_mode="credit",
                admitted_by_user_id=None,
                admitted_by_role="admin",
                admitted_at=stay["admitted_at"],
                discharged_at=None,
                created_at=stay["admitted_at"],
            )
        db.add(admission)
        db.flush()

        db.add(
            models.BedAssignment(
                id=new_id("ba"),
                hospital_id=hid,
                admission_id=admission.id,
                ward_id=bed.ward_id,
                bed_id=bed.id,
                assigned_at=stay["admitted_at"],
                released_at=admission.discharged_at,
            )
        )

        if not stay["discharged"]:
            db.add(
                models.ProgressNote(
                    id=new_id("pn"),
                    hospital_id=hid,
                    admission_id=admission.id,
                    doctor_id=doctor["doctor"].id,
                    note=f"{stay['diagnosis']}. Patient stable; continue current management.",
                    created_at=now_iso(),
                )
            )
            if nurse is not None:
                db.add(
                    models.NursingNote(
                        id=new_id("nn"),
                        hospital_id=hid,
                        admission_id=admission.id,
                        nurse_id=nurse.id,
                        shift="morning",
                        note="Vitals stable, comfortable at rest. Fluids and medications given as ordered.",
                        created_at=now_iso(),
                    )
                )
            db.add(
                models.Vitals(
                    id=new_id("vit"),
                    hospital_id=hid,
                    appointment_id=None,
                    admission_id=admission.id,
                    patient_id=patient["patient"].id,
                    doctor_id=doctor["doctor"].id,
                    temperature=37.1,
                    blood_pressure="130/85",
                    heart_rate=80,
                    respiratory_rate=18,
                    spo2=96,
                    intake_ml=1500,
                    output_ml=1200,
                    notes="IPD monitoring.",
                    created_at=now_iso(),
                )
            )
            db.add(
                models.Payment(
                    id=new_id("pay"),
                    hospital_id=hid,
                    admission_id=admission.id,
                    patient_id=patient["patient"].id,
                    amount=10000.0,
                    payment_type="ipd_payment",
                    status="completed",
                    payment_method="card",
                    created_at=now_iso(),
                )
            )
        else:
            db.add(
                models.DischargeSummary(
                    id=new_id("ds"),
                    hospital_id=hid,
                    admission_id=admission.id,
                    doctor_id=doctor["doctor"].id,
                    diagnosis_final=stay["diagnosis"],
                    hospital_course="Admitted, treated conservatively, improved over the stay.",
                    condition_at_discharge="Stable",
                    discharge_medications="Continue prescribed oral medications.",
                    follow_up_advice="Review in OPD in one week.",
                    discharge_type="routine",
                    discharged_at=admission.discharged_at,
                    created_at=now_iso(),
                )
            )


def _seed_maternity(db: Session, hid: str, doctors: list, patients: list) -> None:
    obgyn = next((d for d in doctors if d["department"] == "Obstetrics & Gynecology"), None)
    if obgyn is None:
        return

    for patient, lmp, weeks in (
        (patients[4], _date(-190), 27),
        (patients[10], _date(-150), 21),
    ):
        edd = (datetime.fromisoformat(lmp) + timedelta(days=280)).date().isoformat()
        pregnancy = models.PregnancyRecord(
            id=new_id("preg"),
            hospital_id=hid,
            patient_id=patient["patient"].id,
            lmp=lmp,
            edd=edd,
            gravida=2,
            para=1,
            height=160.0,
            pre_pregnancy_weight=58.0,
            blood_group=patient["patient"].blood_group,
            risk_factors=[],
            status="active",
            notes="Booking visit complete; routine antenatal care.",
            created_at=now_iso(),
        )
        db.add(pregnancy)
        db.flush()
        db.add(
            models.ANCVisit(
                id=new_id("anc"),
                hospital_id=hid,
                pregnancy_id=pregnancy.id,
                patient_id=patient["patient"].id,
                doctor_id=obgyn["doctor"].id,
                date=_date(-3),
                weeks=weeks,
                weight=61.0,
                systolic=118,
                diastolic=76,
                fundal_height=float(weeks - 2),
                hemoglobin=11.2,
                fetal_heart_rate=142,
                notes="Fundal height consistent with dates; fetal movements present.",
                created_at=now_iso(),
            )
        )

    # One delivered patient with a newborn record.
    delivered = patients[6]
    mother_pregnancy = models.PregnancyRecord(
        id=new_id("preg"),
        hospital_id=hid,
        patient_id=delivered["patient"].id,
        lmp=_date(-300),
        edd=_date(-20),
        gravida=1,
        para=1,
        height=158.0,
        pre_pregnancy_weight=55.0,
        blood_group=delivered["patient"].blood_group,
        risk_factors=[],
        status="delivered",
        notes="Delivered at term.",
        created_at=now_iso(),
    )
    db.add(mother_pregnancy)
    db.flush()

    baby = models.Baby(
        id=new_id("baby"),
        hospital_id=hid,
        mother_patient_id=delivered["patient"].id,
        pregnancy_id=mother_pregnancy.id,
        name="Baby of Priya Menon",
        date_of_birth=_date(-20),
        sex="female",
        birth_weight=3.1,
        birth_length=50.0,
        head_circumference=34.0,
        delivery_type="normal",
        gestational_weeks=39,
        created_at=now_iso(),
    )
    db.add(baby)
    db.flush()

    db.add(
        models.GrowthMeasurement(
            id=new_id("gm"),
            hospital_id=hid,
            baby_id=baby.id,
            date=_date(-10),
            weight=3.4,
            height=51.0,
            head_circumference=35.0,
            created_at=now_iso(),
        )
    )
    db.add(
        models.Immunization(
            id=new_id("imm"),
            hospital_id=hid,
            baby_id=baby.id,
            vaccine="BCG",
            age_label="At birth",
            due_date=_date(-20),
            status="given",
            given_date=_date(-20),
            created_at=now_iso(),
        )
    )
    db.add(
        models.Immunization(
            id=new_id("imm"),
            hospital_id=hid,
            baby_id=baby.id,
            vaccine="Hepatitis B (Birth dose)",
            age_label="At birth",
            due_date=_date(-20),
            status="given",
            given_date=_date(-20),
            created_at=now_iso(),
        )
    )
