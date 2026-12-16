import AuthLayout from "../../components/AuthLayout";
import SignUpForm from "./SignUpForm";

export default function SignUp() {
    return (
        <AuthLayout title="Sign up" brandTitle="Join Zocial" prompt="Already have an account?" link={{ to: "/login", label: "Log in" }}>
            <SignUpForm />
        </AuthLayout>
    );
}
