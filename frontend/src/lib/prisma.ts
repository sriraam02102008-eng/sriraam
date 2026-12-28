import { PrismaClient } from "@prisma/client";

function resolveDatabaseUrl(): string {
  const envUrl = process.env.DATABASE_URL?.trim();
  if (envUrl) return envUrl;
  if (process.env.VERCEL) return "file:/tmp/sriraam_studio.db";
  return "file:../../data/sriraam_studio.db";
}

const globalForPrisma = globalThis as unknown as {
  basePrisma: PrismaClient | undefined;
  vercelDbPromise: Promise<void> | undefined;
};

const basePrisma =
  globalForPrisma.basePrisma ??
  new PrismaClient({
    datasourceUrl: resolveDatabaseUrl(),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.basePrisma = basePrisma;
}

async function bootstrapVercelSqlite() {
  if (!process.env.VERCEL) return;
  const dbUrl = resolveDatabaseUrl();
  if (!dbUrl.startsWith("file:")) return;

  const statements = [
    `CREATE TABLE IF NOT EXISTS "Customer" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "phone" TEXT NOT NULL,
      "address" TEXT,
      "notes" TEXT,
      "registrationDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "Customer_phone_key" ON "Customer"("phone")`,
    `CREATE TABLE IF NOT EXISTS "PhotoJob" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "customerId" TEXT,
      "customerName" TEXT,
      "customerPhone" TEXT,
      "serviceType" TEXT NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'COMPLETED',
      "originalFilename" TEXT NOT NULL,
      "originalPath" TEXT NOT NULL,
      "processedFilename" TEXT,
      "processedPath" TEXT,
      "secondaryPath" TEXT,
      "fullResPath" TEXT,
      "widthCm" REAL NOT NULL DEFAULT 3.05,
      "heightCm" REAL NOT NULL DEFAULT 4.05,
      "dpi" INTEGER NOT NULL DEFAULT 200,
      "pixelWidth" INTEGER NOT NULL DEFAULT 240,
      "pixelHeight" INTEGER NOT NULL DEFAULT 319,
      "outputFormat" TEXT NOT NULL DEFAULT 'JPEG+PNG',
      "copies" INTEGER NOT NULL DEFAULT 1,
      "paperSize" TEXT,
      "backgroundColor" TEXT,
      "faceDetected" BOOLEAN NOT NULL DEFAULT false,
      "tiltDegrees" REAL,
      "alignmentApplied" BOOLEAN NOT NULL DEFAULT false,
      "warningMessage" TEXT,
      "metadataJson" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL,
      CONSTRAINT "PhotoJob_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS "PhotoJob_serviceType_status_createdAt_idx" ON "PhotoJob"("serviceType", "status", "createdAt")`,
    `CREATE INDEX IF NOT EXISTS "PhotoJob_createdAt_idx" ON "PhotoJob"("createdAt")`,
    `CREATE TABLE IF NOT EXISTS "PrintOrder" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "orderNumber" TEXT NOT NULL,
      "customerId" TEXT,
      "customerName" TEXT NOT NULL,
      "customerPhone" TEXT NOT NULL,
      "orderDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "printType" TEXT NOT NULL,
      "printSize" TEXT NOT NULL,
      "copies" INTEGER NOT NULL DEFAULT 1,
      "pricePerCopy" REAL NOT NULL DEFAULT 0,
      "totalAmount" REAL NOT NULL DEFAULT 0,
      "advancePayment" REAL NOT NULL DEFAULT 0,
      "remainingBalance" REAL NOT NULL DEFAULT 0,
      "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID',
      "orderStatus" TEXT NOT NULL DEFAULT 'PENDING',
      "notes" TEXT,
      "photoJobId" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL,
      CONSTRAINT "PrintOrder_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "PrintOrder_orderNumber_key" ON "PrintOrder"("orderNumber")`,
    `CREATE INDEX IF NOT EXISTS "PrintOrder_orderDate_idx" ON "PrintOrder"("orderDate")`,
    `CREATE INDEX IF NOT EXISTS "PrintOrder_paymentStatus_orderStatus_idx" ON "PrintOrder"("paymentStatus", "orderStatus")`,
    `CREATE TABLE IF NOT EXISTS "StudioSettings" (
      "id" INTEGER NOT NULL PRIMARY KEY,
      "shopName" TEXT NOT NULL DEFAULT 'SRIRAAM STUDIO',
      "shopTagline" TEXT NOT NULL DEFAULT 'Photography & Instant Print Studio',
      "shopAddress" TEXT NOT NULL DEFAULT '',
      "contactNumber" TEXT NOT NULL DEFAULT '',
      "logoPath" TEXT,
      "defaultWidthCm" REAL NOT NULL DEFAULT 3.05,
      "defaultHeightCm" REAL NOT NULL DEFAULT 4.05,
      "defaultDpi" INTEGER NOT NULL DEFAULT 200,
      "defaultPaperSize" TEXT NOT NULL DEFAULT '4x6',
      "defaultBgColor" TEXT NOT NULL DEFAULT '#FFFFFF',
      "imageQuality" INTEGER NOT NULL DEFAULT 95,
      "autoSaveJobs" BOOLEAN NOT NULL DEFAULT true,
      "themePreference" TEXT NOT NULL DEFAULT 'dark',
      "languageMode" TEXT NOT NULL DEFAULT 'bilingual',
      "segmentationModel" TEXT NOT NULL DEFAULT 'u2net_human_seg',
      "maxStorageMb" INTEGER NOT NULL DEFAULT 2048,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ServiceRecord" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "slug" TEXT NOT NULL,
      "titleEn" TEXT NOT NULL,
      "titleTa" TEXT NOT NULL,
      "subtitleEn" TEXT NOT NULL,
      "category" TEXT NOT NULL,
      "isActive" BOOLEAN NOT NULL DEFAULT true,
      "comingSoon" BOOLEAN NOT NULL DEFAULT false,
      "route" TEXT NOT NULL,
      "imagePath" TEXT NOT NULL,
      "sortOrder" INTEGER NOT NULL DEFAULT 0,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ServiceRecord_slug_key" ON "ServiceRecord"("slug")`,
  ];

  for (const sql of statements) {
    await basePrisma.$executeRawUnsafe(sql);
  }

  await basePrisma.studioSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });

  const existingServices = await basePrisma.serviceRecord.count();
  if (existingServices === 0) {
    const defaults = [
      { slug: "passport-original", titleEn: "Passport Photo", titleTa: "பாஸ்போர்ட் போட்டோ (அசல் பின்னணி)", subtitleEn: "Original studio background, identity-locked crop, shadow cleanup & 200 DPI print export", category: "CORE", route: "/passport", imagePath: "/images/service-passport-original.jpg", sortOrder: 1, comingSoon: false },
      { slug: "passport-white", titleEn: "White Background Passport", titleTa: "வெள்ளை பின்னணி பாஸ்போர்ட்", subtitleEn: "Clean #FFFFFF background cutout with natural hair edges and identity-safe enhancement", category: "CORE", route: "/white-background", imagePath: "/images/service-passport-white.jpg", sortOrder: 2, comingSoon: false },
      { slug: "multiple-prints", titleEn: "Multiple Passport Prints", titleTa: "பல நகல் பிரிண்ட் ஷீட்", subtitleEn: "Auto-arrange 4, 8, 16, 32 or custom copies onto A4 or 4×6 photo sheets (JPEG + PDF)", category: "PRINT", route: "/multiple-prints", imagePath: "/images/service-multiple-prints.jpg", sortOrder: 3, comingSoon: false },
      { slug: "photo-cleanup", titleEn: "Photo Cleanup", titleTa: "பழைய புகைப்பட சீரமைப்பு", subtitleEn: "Restore old & damaged photos — deblur, color balance, denoise & scratch removal", category: "RESTORATION", route: "/photo-cleanup", imagePath: "/images/service-photo-cleanup.jpg", sortOrder: 4, comingSoon: false },
      { slug: "print-orders", titleEn: "Print Order Management", titleTa: "பிரிண்ட் ஆர்டர் பதிவு", subtitleEn: "Track customer orders, copy counts, advance payments, balance & delivery status", category: "MANAGEMENT", route: "/orders", imagePath: "/images/service-print-orders.jpg", sortOrder: 5, comingSoon: false },
      { slug: "customers", titleEn: "Customer Management", titleTa: "வாடிக்கையாளர் விவரம்", subtitleEn: "Manage repeat studio customers, contact numbers, orders & total spending", category: "MANAGEMENT", route: "/customers", imagePath: "/images/service-customers.jpg", sortOrder: 6, comingSoon: false },
      { slug: "bg-change", titleEn: "Photo Background Change", titleTa: "பின்னணி மாற்றம்", subtitleEn: "Replace backgrounds with custom studio blue, grey, or scenic studio backdrops", category: "EXPANSION", route: "/other-services?tool=bg-change", imagePath: "/images/service-passport-white.jpg", sortOrder: 7, comingSoon: true },
      { slug: "size-conversion", titleEn: "Photo Size Conversion", titleTa: "புகைப்பட அளவு மாற்றம்", subtitleEn: "Convert photos to Visa, Stamp, PAN, Aadhaar, or custom cm/inch DPI specs", category: "EXPANSION", route: "/other-services?tool=size-conversion", imagePath: "/images/service-multiple-prints.jpg", sortOrder: 8, comingSoon: true },
      { slug: "id-card-photo", titleEn: "ID Card Photo", titleTa: "அடையாள அட்டை போட்டோ", subtitleEn: "School, college, and corporate ID portrait layout with crisp border framing", category: "EXPANSION", route: "/other-services?tool=id-card", imagePath: "/images/service-passport-original.jpg", sortOrder: 9, comingSoon: true },
      { slug: "custom-editing", titleEn: "Custom Photo Editing", titleTa: "தனிப்பயன் எடிட்டிங்", subtitleEn: "Family portrait retouch, framing & studio finishing services", category: "EXPANSION", route: "/other-services?tool=custom-editing", imagePath: "/images/service-photo-cleanup.jpg", sortOrder: 10, comingSoon: true },
    ];
    for (const s of defaults) {
      await basePrisma.serviceRecord.upsert({
        where: { slug: s.slug },
        update: {},
        create: s,
      });
    }
  }
}

async function ensureVercelDbReady() {
  if (!process.env.VERCEL) return;
  if (!globalForPrisma.vercelDbPromise) {
    globalForPrisma.vercelDbPromise = bootstrapVercelSqlite().catch((err) => {
      globalForPrisma.vercelDbPromise = undefined;
      throw err;
    });
  }
  await globalForPrisma.vercelDbPromise;
}

export const prisma = basePrisma.$extends({
  query: {
    $allModels: {
      async $allOperations({ args, query }) {
        await ensureVercelDbReady();
        return query(args);
      },
    },
  },
});
