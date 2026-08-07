import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Features from './components/Features';
import Pricing from './components/Pricing';
import Testimonials from './components/Testimonials';
import CTA from './components/CTA';
// #if newsletter
import Newsletter from './components/Newsletter';
// #endif
import Footer from './components/Footer';

function App() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="pt-16"> {/* Add padding for fixed navbar */}
        <Hero />
        <Features />
        <Pricing />
        <Testimonials />
        {/* #if newsletter */}
        <Newsletter />
        {/* #endif */}
        <CTA />
      </main>
      <Footer />
    </div>
  );
}

export default App;
