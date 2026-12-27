
import { Outlet } from "react-router-dom";
import Navbar from "../customer/navbar";
import CustomerSidebar from "../customer/sidebar";
import AIShoppingAssistant from "./AishoppingAssistant";
import "./layout.css";

const CustomerLayout = () => {
    return (
        <div className="customer-layout">
            <CustomerSidebar />

            <div className="customer-content">
                <Navbar />

                <main className="customer-main">
                    <Outlet />
                </main>
            </div>

            {/* AI Shopping Assistant */}
            <AIShoppingAssistant />
        </div>
    );
};

export default CustomerLayout;
