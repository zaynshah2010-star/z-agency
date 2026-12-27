# Run from the z-agency folder. Signs a TEST invoice and validates it with the official SDK. Sends nothing.
param([string]$Sdk = "C:\Users\user\Downloads\zatca-einvoicing-sdk-Java-238-R3.4.9\zatca-einvoicing-sdk-Java-238-R3.4.9")
$out = "$env:USERPROFILE\Downloads\zagency-TEST-invoice.xml"
npx tsx scripts/zatca-sample.ts "$Sdk\Data\Certificates\cert.pem" "$Sdk\Data\Certificates\ec-secp256k1-priv-key.pem" $out
if ($LASTEXITCODE -ne 0) { exit 1 }
fatoora -validate -invoice $out *>&1 | Tee-Object "$env:USERPROFILE\Downloads\zagency-TEST-validation.log"
