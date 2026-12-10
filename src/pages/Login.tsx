import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Send } from "lucide-react";
import { motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { authenticateUser, createUser } from "@/data/appDatabase";
import { authFormSchema, type AuthFormValues } from "@/schemas/forms";
import { apiRequest, useHttpBackend } from "@/services/httpApi";
import type { AuthSession } from "@/services/authService";

const Login = () => {
  const { loginWithUser, loginWithSession } = useAuth();
  const navigate = useNavigate();
  const eventId = useLocation().state?.eventId;
  const destination = typeof eventId === "string" && eventId ? `/event/${encodeURIComponent(eventId)}` : "/";
  const { toast } = useToast();
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const form = useForm<AuthFormValues>({
    resolver: zodResolver(authFormSchema(authMode)),
    defaultValues: { name: "", email: "", password: "" },
  });

  const handleSubmit = async (values: AuthFormValues) => {
    if (useHttpBackend) {
      try {
        const session = await apiRequest<AuthSession>(authMode === "signup" ? "/auth/register" : "/auth/login", { method: "POST", body: JSON.stringify(values) });
        loginWithSession(session);
        navigate(destination, { replace: true });
      } catch (error) {
        toast({ title: "Couldn't sign in", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
      }
      return;
    }
    if (authMode === "signup") {
      const result = await createUser({
        email: values.email,
        password: values.password,
        name: values.name,
      });
      if (!result.ok) {
        toast({ title: "Sign Up failed", description: result.error, variant: "destructive" });
        return;
      }
      loginWithUser(result.user);
      toast({ title: "Account created", description: "Welcome to flyer." });
      navigate(destination, { replace: true });
      return;
    }

    const signIn = await authenticateUser({ email: values.email, password: values.password });
    if (!signIn.ok) {
      toast({ title: "Sign In failed", description: signIn.error, variant: "destructive" });
      return;
    }
    loginWithUser(signIn.user);
    navigate(destination, { replace: true });
  };

  const toggleAuthMode = () => {
    setAuthMode((current) => (current === "signin" ? "signup" : "signin"));
    form.reset({ name: "", email: form.getValues("email"), password: "" });
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm"
      >
        <h1 className="mb-2 flex items-center justify-center gap-2 text-center text-4xl font-medium tracking-tight text-primary">
          <Send className="h-7 w-7 rotate-12" />
          <span>flyer</span>
        </h1>
        <p className="text-sm text-muted-foreground text-center mb-10">Discover campus events. Show up. Get rewarded.</p>

        <Form {...form}>
            <motion.form
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              onSubmit={form.handleSubmit(handleSubmit)}
              className="space-y-4"
              noValidate
            >
              <p className="text-sm font-semibold text-foreground">
                {authMode === "signin" ? "Sign In" : "Sign Up"}
              </p>

              {authMode === "signup" && (
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <Input {...field} autoComplete="name" aria-label="Full Name" placeholder="Full Name" className="rounded-xl h-12" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input
                        {...field}
                        type="email"
                        autoComplete="email"
                        aria-label="University Email"
                        placeholder="University Email"
                        className="rounded-xl h-12"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input
                        {...field}
                        type="password"
                        autoComplete={authMode === "signin" ? "current-password" : "new-password"}
                        aria-label="Password"
                        placeholder="Password"
                        className="rounded-xl h-12"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {authMode === "signup" && <p className="text-xs text-muted-foreground">New accounts are students. Officer access is assigned by your administrator.</p>}
              <Button type="submit" disabled={form.formState.isSubmitting} className="w-full h-12 rounded-xl text-base font-bold">
                {authMode === "signin" ? "Sign In" : "Create Account"}
              </Button>

              <p className="text-xs text-center text-muted-foreground">
                {authMode === "signin" ? "Don't have an account?" : "Already have an account?"}{" "}
                <button type="button" onClick={toggleAuthMode} className="text-primary font-semibold">
                  {authMode === "signin" ? "Sign Up" : "Sign In"}
                </button>
              </p>
            </motion.form>
        </Form>
      </motion.div>
    </div>
  );
};

export default Login;
