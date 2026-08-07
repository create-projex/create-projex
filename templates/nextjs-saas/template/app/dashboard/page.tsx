import { auth, signOut } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <main className="min-h-screen p-8 bg-gray-50">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/" });
            }}
          >
            <button
              type="submit"
              className="px-4 py-2 text-sm rounded-md border border-gray-300 hover:bg-gray-100 transition-colors"
            >
              Sign out
            </button>
          </form>
        </div>

        <div className="rounded-xl bg-white p-6 shadow-sm border border-gray-200">
          <h2 className="text-lg font-semibold text-gray-800 mb-2">
            Welcome back{session.user.name ? `, ${session.user.name}` : ""}!
          </h2>
          <p className="text-gray-600">
            You are signed in as <strong>{session.user.email}</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {["Feature 1", "Feature 2", "Feature 3"].map((feature) => (
            <div
              key={feature}
              className="rounded-xl bg-white p-6 shadow-sm border border-gray-200"
            >
              <h3 className="font-semibold text-gray-800">{feature}</h3>
              <p className="text-sm text-gray-500 mt-1">
                Add your content here.
              </p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
