import type { Metadata } from "next";
import { Card, Notice, PageHeader } from "@/components/ui/primitives";
import { requirePageUser } from "@/server/auth/session";
import { listVerifiedOrganizations } from "@/server/services/organization.service";
import { UploadOfferForm } from "./upload-offer-form";

export const metadata: Metadata = { title: "Upload offer letter" };

export default async function UploadOfferPage() {
  const user = await requirePageUser(["CANDIDATE"]);
  const orgs = await listVerifiedOrganizations();
  return (
    <>
      <PageHeader
        title="Upload an offer letter"
        description="Your letter is checked for duplicates and fraud signals, then sent to the issuing company for verification."
      />
      {user.blacklisted ? (
        <Notice tone="danger" title="Uploads are disabled for this account">
          Blacklisted accounts cannot upload offers. See Blacklist &amp; appeals.
        </Notice>
      ) : (
        <Card>
          <UploadOfferForm companies={orgs.map((o) => o.name)} />
        </Card>
      )}
    </>
  );
}
