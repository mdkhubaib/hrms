/* Amaanaa Logistics Desk Customizations */
frappe.provide("cargohr");

$(document).on("toolbar_setup", function() {
    $(".navbar-brand").attr("title", "Amaanaa Logistics");
});

$(document).ready(function() {
    document.title = "Amaanaa Logistics HR";
});
