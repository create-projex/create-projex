// #if animations
import { motion } from 'framer-motion';
// #endif
import { useState } from 'react';
import { Mail } from 'lucide-react';
import { content } from '../data/content';

export default function Newsletter() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // TODO: Connect to your email service provider (Mailchimp, ConvertKit, Resend, etc.)
    // Example: POST to your API route with { email }
    setSubmitted(true);
  };

  const formContent = submitted ? (
    <div className="text-center py-4">
      <div className="text-5xl mb-4">🎉</div>
      <p className="text-xl font-semibold text-white">You're on the list!</p>
      <p className="text-primary-100 mt-2">We'll notify you of updates and news.</p>
    </div>
  ) : (
    <form onSubmit={handleSubmit} className="max-w-md mx-auto flex gap-3">
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Enter your email"
        required
        className="flex-1 px-4 py-3 rounded-lg border-0 text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-primary-600 outline-none"
      />
      <button
        type="submit"
        className="px-6 py-3 bg-white text-primary-600 rounded-lg font-semibold hover:bg-gray-100 transition-colors whitespace-nowrap"
      >
        Subscribe
      </button>
    </form>
  );

  return (
    <section className="section-padding bg-primary-700">
      <div className="container-width">
        {/* #if animations */}
        <motion.div
          className="text-center max-w-2xl mx-auto"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
        >
          <div className="flex justify-center mb-4">
            <div className="p-3 bg-primary-500 rounded-full">
              <Mail className="h-6 w-6 text-white" />
            </div>
          </div>
          <h2 className="text-3xl font-bold text-white mb-4">Stay in the Loop</h2>
          <p className="text-primary-100 mb-8">
            Get the latest updates about {content.company.product} delivered straight to your inbox.
            No spam, unsubscribe anytime.
          </p>
          {formContent}
        </motion.div>
        {/* #endif */}

        {/* #if !animations */}
        <div className="text-center max-w-2xl mx-auto">
          <div className="flex justify-center mb-4">
            <div className="p-3 bg-primary-500 rounded-full">
              <Mail className="h-6 w-6 text-white" />
            </div>
          </div>
          <h2 className="text-3xl font-bold text-white mb-4">Stay in the Loop</h2>
          <p className="text-primary-100 mb-8">
            Get the latest updates about {content.company.product} delivered straight to your inbox.
            No spam, unsubscribe anytime.
          </p>
          {formContent}
        </div>
        {/* #endif */}
      </div>
    </section>
  );
}
