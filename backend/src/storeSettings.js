const { SiteSettings } = require("./models");

// Old records lack fields that were previously supplied by the model defaults.
// Explicit empty arrays stay empty and can be used to disable checkout.
async function readStoreSettings() {
  const stored = await SiteSettings.findOne({ key: "default" }).lean();
  const defaults = new SiteSettings().toObject();
  return { ...defaults, ...stored };
}

function activeDeliveryZones(settings) {
  return (settings.deliveryZones ?? []).filter(zone => zone.name && zone.isActive !== false
    && Number.isSafeInteger(zone.feeMinor) && zone.feeMinor >= 0);
}

function activePaymentMethods(settings) {
  return (settings.paymentMethods ?? []).filter(method => method.code === "cod" && method.isActive === true);
}

module.exports = { readStoreSettings, activeDeliveryZones, activePaymentMethods };
