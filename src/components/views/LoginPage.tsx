// src/components/views/LoginPage.tsx
import React from "react";

/**
 * Login home page for the Billing Management Platform.
 *
 * Features:
 * - Displays the product logo (kanakku-icon.png from the public folder).
 * - Showcases a hero illustration that explains the benefits of the platform.
 * - Provides a short list of key advantages.
 * - Includes a login form (email + password) with a "Login" button.
 * - Offers a "Sign up" link for new users.
 *
 * TailwindCSS is used for styling – the project already includes Tailwind via
 * `@tailwindcss/vite`.
 */
export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="max-w-4xl w-full bg-white rounded-xl shadow-lg overflow-hidden flex flex-col md:flex-row">
        {/* Left side – illustration and product value proposition */}
        <div className="md:w-1/2 p-8 bg-gradient-to-br from-indigo-100 to-indigo-200 flex flex-col justify-center">
          <div className="flex justify-center mb-6">
            <img
              src="/kanakku-icon.png"
              alt="Billing Platform Logo"
              className="h-48 w-auto rounded-full bg-white p-2 shadow-2xl"
            />
          </div>
          <h1 className="text-3xl font-bold text-gray-800 mb-4 text-center">
            Streamline Your Billing &amp; Invoicing
          </h1>
          <p className="text-gray-600 mb-6 text-center">
            A modern, open‑source platform built for SaaS businesses, freelancers and
            agencies. Manage invoices, payments, taxes, and reporting in one place.
          </p>
          {/* Feature list */}
          <ul className="space-y-3 text-gray-700">
            <li className="flex items-start">
              <svg
                className="h-5 w-5 text-indigo-600 flex-shrink-0 mr-2"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
              <span>Fast, automated invoicing</span>
            </li>
            <li className="flex items-start">
              <svg
                className="h-5 w-5 text-indigo-600 flex-shrink-0 mr-2"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4"
                />
              </svg>
              <span>Real‑time payment tracking</span>
            </li>
            <li className="flex items-start">
              <svg
                className="h-5 w-5 text-indigo-600 flex-shrink-0 mr-2"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 8v4l3 3"
                />
              </svg>
              <span>Secure, GDPR‑compliant data storage</span>
            </li>
          </ul>
          {/* Hero illustration – placeholder image */}
          <img
            src="/login-hero.png"
            alt="Illustration of billing workflow"
            className="mt-6 w-full rounded-md shadow-md"
          />
        </div>

        {/* Right side – login form */}
        <div className="md:w-1/2 p-8 flex flex-col justify-center">
          <form className="space-y-6">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                Email address
              </label>
              <input
                type="email"
                id="email"
                name="email"
                required
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                Password
              </label>
              <input
                type="password"
                id="password"
                name="password"
                required
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                placeholder="••••••••"
              />
            </div>
            <div className="flex items-center justify-between">
              <a href="#signup" className="text-sm text-indigo-600 hover:underline">
                Create an account
              </a>
              <button
                type="submit"
                className="inline-flex items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                Login
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

