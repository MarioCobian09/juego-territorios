CREATE TABLE `acciones` (
	`partida_id` text NOT NULL,
	`seq` integer NOT NULL,
	`jugador` text NOT NULL,
	`accion` text NOT NULL,
	`eventos` text NOT NULL,
	`ts` integer NOT NULL,
	PRIMARY KEY(`partida_id`, `seq`),
	FOREIGN KEY (`partida_id`) REFERENCES `partidas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `asientos` (
	`partida_id` text NOT NULL,
	`player_id` text NOT NULL,
	`nombre` text NOT NULL,
	`token_hash` text,
	`es_bot` integer NOT NULL,
	PRIMARY KEY(`partida_id`, `player_id`),
	FOREIGN KEY (`partida_id`) REFERENCES `partidas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `partidas` (
	`id` text PRIMARY KEY NOT NULL,
	`codigo` text NOT NULL,
	`estado` text NOT NULL,
	`seq` integer NOT NULL,
	`estado_json` text NOT NULL,
	`rng_bots` text NOT NULL,
	`creada` integer NOT NULL,
	`actualizada` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `partidas_codigo_unique` ON `partidas` (`codigo`);--> statement-breakpoint
CREATE INDEX `partidas_actualizada` ON `partidas` (`actualizada`);