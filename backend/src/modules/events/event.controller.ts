import type { NextFunction, Request, Response } from 'express';
import {
  addSeatsSchema,
  searchEventsQuerySchema,
  type CreateEventInput,
  type UpdateEventInput,
} from './event.schema';
import type { EventService } from './event.service';

export class EventController {
  constructor(private readonly eventService: EventService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const event = await this.eventService.createEvent(req.body as CreateEventInput);
      res.status(201).json(event);
    } catch (err) {
      next(err);
    }
  };

  list = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const events = await this.eventService.listUpcoming();
      res.status(200).json(events);
    } catch (err) {
      next(err);
    }
  };

  search = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = searchEventsQuerySchema.parse(req.query);
      const events = await this.eventService.searchUpcoming(query);
      res.status(200).json(events);
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      const event = await this.eventService.updateEvent(id, req.body as UpdateEventInput);
      res.status(200).json(event);
    } catch (err) {
      next(err);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      await this.eventService.deleteEvent(id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  addSeats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      const body = addSeatsSchema.parse(req.body);
      const event = await this.eventService.addSeats(id, body.seats);
      res.status(200).json(event);
    } catch (err) {
      next(err);
    }
  };
}
