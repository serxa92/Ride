import { useEffect } from "react";
import axios from "axios";
import Nav from "../components/site/Nav";
import Hero from "../components/site/Hero";
import About from "../components/site/About";
import Gallery from "../components/site/Gallery";
import Merch from "../components/site/Merch";
import Social from "../components/site/Social";
import Footer from "../components/site/Footer";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function Landing() {
  useEffect(() => {
    axios.get(`${API}/`).catch(() => {});
  }, []);

  return (
    <div className="relative bg-ink-950 text-ink-50 font-body min-h-screen overflow-x-hidden">
      <div className="grain-layer" aria-hidden />
      <Nav />
      <main>
        <Hero />
        <About />
        <Gallery />
        <Merch />
        <Social />
      </main>
      <Footer />
    </div>
  );
}
