ALTER TABLE `inventoryReplenishmentRequests` DROP INDEX `inventoryReplenishmentRequests_open_item`;--> statement-breakpoint
ALTER TABLE `inventoryReplenishmentRequests` ADD `openLockKey` varchar(255);--> statement-breakpoint
ALTER TABLE `users` ADD `passwordHash` varchar(255);--> statement-breakpoint
ALTER TABLE `inventoryReplenishmentRequests` ADD CONSTRAINT `inventoryReplenishmentRequests_open_lock` UNIQUE(`openLockKey`);--> statement-breakpoint
CREATE INDEX `inventoryReplenishmentRequests_branch_product_status` ON `inventoryReplenishmentRequests` (`branchId`,`productKey`,`status`);--> statement-breakpoint
CREATE INDEX `users_email_idx` ON `users` (`email`);