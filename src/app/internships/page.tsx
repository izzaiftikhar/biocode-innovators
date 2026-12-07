
import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import InternshipListings from "./InternshipListings";

export const metadata: Metadata = {
  title: "Research Internships",
  description:
    "Explore unpaid BioCode Innovators internships. No registration or participation fee; a Rs. 500 completion-certificate fee applies only after successful completion and final-work approval.",
};

export default function Internships() {
  return (
    <>
      <PageHeader
        title="Internships"
        intro="Join our internship program with no registration fee; only a one-time certificate fee applies upon successful completion and approval."
      />

      <InternshipListings />
    </>
  );
}
