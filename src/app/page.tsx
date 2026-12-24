import { Calculator } from "@/components/Calculator";
import { Chat } from "@/components/Chat";
import { Checklist } from "@/components/Checklist";
import { Footer, Header } from "@/components/Chrome";
import { Faq } from "@/components/Faq";
import { JourneyFilm } from "@/components/JourneyFilm";
import { Manasik } from "@/components/Manasik";
import { Packages } from "@/components/Packages";
import { Register } from "@/components/Register";
import { Reveal } from "@/components/Reveal";
import { Schedule } from "@/components/Schedule";
import { Stats } from "@/components/Stats";
import { TodayProvider } from "@/components/TodayProvider";
import { Tracker } from "@/components/Tracker";
import { Trust } from "@/components/Trust";
import { todayJakarta } from "@/lib/format";

export default function Home() {
  return (
    <TodayProvider built={todayJakarta()}>
      <Header />
      <main id="isi">
        <JourneyFilm />
        <Stats />
        <Packages />
        <Schedule />
        <Calculator />
        <Manasik />
        <Checklist />
        <Tracker />
        <Trust />
        <Faq />
        <Register />
      </main>
      <Footer />
      <Chat />
      <Reveal />
    </TodayProvider>
  );
}
