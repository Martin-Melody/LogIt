<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { cn } from "$lib/utils.js";
	import { onBack } from "$lib/components/sheet/sheet";

	let {
		ref = $bindable(null),
		class: className,
		sideOffset = 4,
		align = "end",
		portalProps,
		children,
		...restProps
	}: DropdownMenuPrimitive.ContentProps & {
		portalProps?: DropdownMenuPrimitive.PortalProps;
	} = $props();

	// Android back closes the open menu, not the screen under it (round 29: back on a workout's ⋯ menu left
	// the workout). The content is only there while open; Escape is how the menu closes itself.
	$effect(() => {
		const el = ref;
		if (!el) return;
		return onBack(() => el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
	});
</script>

<DropdownMenuPrimitive.Portal {...portalProps}>
	<DropdownMenuPrimitive.Content
		bind:ref
		{sideOffset}
		{align}
		data-slot="dropdown-menu-content"
		class={cn(
			"bg-popover text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 z-50 min-w-[12rem] origin-(--bits-dropdown-menu-content-transform-origin) rounded-md border p-1 shadow-md outline-none",
			className
		)}
		{...restProps}
	>
		{@render children?.()}
	</DropdownMenuPrimitive.Content>
</DropdownMenuPrimitive.Portal>
